<?php
defined( 'ABSPATH' ) || exit;

/**
 * Sends the customer to the gateway's payment page and completes the order when
 * the gateway reports, with a signed webhook, that the transfer arrived.
 */
class Nexora_InstaPay_Gateway extends WC_Payment_Gateway {
	const ID              = 'nexora_instapay';
	const SECRET_OPTION   = 'nexora_instapay_webhook_secret';
	const SESSION_META    = '_nexora_instapay_session';
	const MAX_CLOCK_DRIFT = 300;

	public function __construct() {
		$this->id                 = self::ID;
		$this->has_fields         = false;
		$this->method_title       = __( 'InstaPay (Nexora Open Gateway)', 'nexora-instapay-gateway' );
		$this->method_description = __( 'Customers pay with an InstaPay transfer. The order is completed when your gateway confirms the money arrived.', 'nexora-instapay-gateway' );

		$this->form_fields = array(
			'enabled'     => array(
				'title'   => __( 'Enable', 'nexora-instapay-gateway' ),
				'type'    => 'checkbox',
				'label'   => __( 'Accept InstaPay transfers', 'nexora-instapay-gateway' ),
				'default' => 'no',
			),
			'gateway_url' => array(
				'title'       => __( 'Gateway address', 'nexora-instapay-gateway' ),
				'type'        => 'url',
				'description' => __( 'The address of your InstaPay Open Gateway, for example https://pay.example.com', 'nexora-instapay-gateway' ),
			),
			'api_key'     => array(
				'title'       => __( 'API key', 'nexora-instapay-gateway' ),
				'type'        => 'password',
				'description' => __( 'Create one for this store in the gateway dashboard. Saving connects the store and sets up payment updates.', 'nexora-instapay-gateway' ),
			),
			'title'       => array(
				'title'   => __( 'Name at checkout', 'nexora-instapay-gateway' ),
				'type'    => 'text',
				'default' => 'InstaPay',
			),
			'description' => array(
				'title'   => __( 'Text at checkout', 'nexora-instapay-gateway' ),
				'type'    => 'textarea',
				'default' => 'هتحوّل المبلغ من تطبيق InstaPay على موبايلك، والطلب بيتأكد بعد وصول التحويل.',
			),
		);
		$this->init_settings();
		$this->title       = $this->get_option( 'title' );
		$this->description = $this->get_option( 'description' );

		add_action( 'woocommerce_update_options_payment_gateways_' . $this->id, array( $this, 'save_and_connect' ) );
		add_action( 'woocommerce_before_thankyou', array( $this, 'refresh_order' ) );
	}

	public function is_available() {
		return parent::is_available()
			&& 'EGP' === get_woocommerce_currency()
			&& '' !== (string) get_option( self::SECRET_OPTION, '' );
	}

	// Settings.

	/** Saves the settings, then registers this store's webhook using the API key. */
	public function save_and_connect() {
		$this->process_admin_options();
		$this->init_settings();
		delete_option( self::SECRET_OPTION );

		if ( ! $this->get_option( 'gateway_url' ) || ! $this->get_option( 'api_key' ) ) {
			return;
		}
		if ( ! $this->is_safe_address( $this->get_option( 'gateway_url' ) ) ) {
			WC_Admin_Settings::add_error( __( 'The gateway address must start with https://', 'nexora-instapay-gateway' ) );
			return;
		}
		$result = $this->request( 'PUT', '/api/v1/webhook', array( 'url' => WC()->api_request_url( self::ID ) ) );
		if ( is_wp_error( $result ) || empty( $result['webhookSecret'] ) ) {
			$reason = is_wp_error( $result ) ? $result->get_error_message() : __( 'Unexpected answer', 'nexora-instapay-gateway' );
			/* translators: %s: reason */
			WC_Admin_Settings::add_error( sprintf( __( 'Could not connect to the gateway: %s', 'nexora-instapay-gateway' ), $reason ) );
			return;
		}
		update_option( self::SECRET_OPTION, $result['webhookSecret'], false );
		/* translators: %s: merchant name on the gateway */
		WC_Admin_Settings::add_message( sprintf( __( 'Connected to %s.', 'nexora-instapay-gateway' ), $result['merchantName'] ?? '' ) );
		if ( 'EGP' !== get_woocommerce_currency() ) {
			WC_Admin_Settings::add_error( __( 'InstaPay only appears at checkout when the store currency is Egyptian pound (EGP).', 'nexora-instapay-gateway' ) );
		}
	}

	/** The API key is sent with every request, so plain http is only for local tests. */
	private function is_safe_address( $url ) {
		$scheme = wp_parse_url( $url, PHP_URL_SCHEME );
		$host   = wp_parse_url( $url, PHP_URL_HOST );
		return 'https' === $scheme || ( 'http' === $scheme && in_array( $host, array( 'localhost', '127.0.0.1' ), true ) );
	}

	// Checkout.

	public function process_payment( $order_id ) {
		$order  = wc_get_order( $order_id );
		$result = $this->request(
			'POST',
			'/api/v1/sessions',
			array(
				'amount'        => (float) $order->get_total(),
				/* translators: %s: order number */
				'title'         => sprintf( __( 'Order %s', 'nexora-instapay-gateway' ), $order->get_order_number() ),
				'orderRef'      => (string) $order->get_order_number(),
				'customerName'  => $order->get_formatted_billing_full_name(),
				'customerPhone' => $order->get_billing_phone(),
				'successUrl'    => $this->get_return_url( $order ),
				'cancelUrl'     => $order->get_checkout_payment_url(),
				'metadata'      => array( 'wooOrderId' => $order->get_id() ),
			)
		);
		if ( is_wp_error( $result ) || empty( $result['id'] ) || empty( $result['checkoutUrl'] ) ) {
			wc_get_logger()->error(
				is_wp_error( $result ) ? $result->get_error_message() : 'Unexpected answer from the gateway',
				array( 'source' => self::ID )
			);
			wc_add_notice( __( 'InstaPay is not available right now. Try again in a moment or choose another payment method.', 'nexora-instapay-gateway' ), 'error' );
			return array( 'result' => 'failure' );
		}

		// A customer who comes back gets a new session but may still pay the first one.
		$order->add_meta_data( self::SESSION_META, $result['id'] );
		$order->save();
		return array(
			'result'   => 'success',
			'redirect' => $result['checkoutUrl'],
		);
	}

	/** Asks the gateway directly when the customer returns before the webhook. */
	public function refresh_order( $order_id ) {
		$order = wc_get_order( $order_id );
		if ( ! $order || self::ID !== $order->get_payment_method() || $order->is_paid() ) {
			return;
		}
		foreach ( self::session_ids( $order ) as $session_id ) {
			$session = $this->request( 'GET', '/api/v1/sessions/' . rawurlencode( $session_id ) );
			if ( ! is_wp_error( $session ) && in_array( $session['status'] ?? '', array( 'PAID', 'UNDER_REVIEW' ), true ) ) {
				self::apply_status( $order, $session_id, $session );
			}
		}
	}

	// Payment updates.

	public static function receive_webhook() {
		$payload   = (string) file_get_contents( 'php://input' );
		$signature = isset( $_SERVER['HTTP_X_INSTAPAY_SIGNATURE'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_X_INSTAPAY_SIGNATURE'] ) ) : '';
		if ( ! self::is_signature_valid( $payload, $signature, (string) get_option( self::SECRET_OPTION, '' ) ) ) {
			wp_send_json( array( 'error' => 'Invalid signature' ), 401 );
		}

		$event      = json_decode( $payload, true );
		$data       = isset( $event['data'] ) && is_array( $event['data'] ) ? $event['data'] : array();
		$session_id = isset( $data['sessionId'] ) ? (string) $data['sessionId'] : '';
		$order      = self::find_order( $session_id );
		// Not an order of this store, so there is nothing to retry.
		if ( ! $order ) {
			wp_send_json( array( 'ok' => true, 'ignored' => true ) );
		}
		self::apply_status( $order, $session_id, $data );
		wp_send_json( array( 'ok' => true ) );
	}

	public static function is_signature_valid( $payload, $header, $secret ) {
		if ( '' === $secret || ! preg_match( '/^t=(\d+),v1=([a-f0-9]{64})$/', $header, $parts ) ) {
			return false;
		}
		return abs( time() - (int) $parts[1] ) <= self::MAX_CLOCK_DRIFT
			&& hash_equals( hash_hmac( 'sha256', $parts[1] . '.' . $payload, $secret ), $parts[2] );
	}

	private static function find_order( $session_id ) {
		if ( '' === $session_id ) {
			return null;
		}
		$orders = wc_get_orders(
			array(
				'limit'          => 1,
				'payment_method' => self::ID,
				'meta_query'     => array(
					array(
						'key'   => self::SESSION_META,
						'value' => $session_id,
					),
				),
			)
		);
		$order  = $orders ? $orders[0] : null;
		return $order && in_array( $session_id, self::session_ids( $order ), true ) ? $order : null;
	}

	/** Oldest first; WooCommerce does not promise an order for repeated meta. */
	private static function session_ids( $order ) {
		$ids = array();
		foreach ( $order->get_meta( self::SESSION_META, false ) as $meta ) {
			$ids[ (int) $meta->id ] = (string) $meta->value;
		}
		ksort( $ids );
		return array_values( $ids );
	}

	/** Applies a session's state. Safe to repeat: a paid order is never changed. */
	private static function apply_status( $order, $session_id, $session ) {
		if ( $order->is_paid() || $order->has_status( 'refunded' ) ) {
			return;
		}
		$status = $session['status'] ?? '';
		$paid   = (string) ( $session['payableAmount'] ?? '' );

		if ( 'PAID' === $status ) {
			$matches = abs( (float) ( $session['amount'] ?? 0 ) - (float) $order->get_total() ) < 0.005
				&& ( $session['currency'] ?? '' ) === $order->get_currency();
			if ( ! $matches ) {
				/* translators: %s: amount */
				$order->update_status( 'on-hold', sprintf( __( 'InstaPay received %s EGP, but the order total has changed. Check before shipping.', 'nexora-instapay-gateway' ), $paid ) );
				return;
			}
			/* translators: %s: amount */
			$order->add_order_note( sprintf( __( 'InstaPay transfer of %s EGP confirmed.', 'nexora-instapay-gateway' ), $paid ) );
			$order->payment_complete( $session_id );
		} elseif ( 'UNDER_REVIEW' === $status && $order->has_status( array( 'pending', 'failed' ) ) ) {
			$order->update_status( 'on-hold', __( 'InstaPay payment is waiting for your review in the gateway dashboard.', 'nexora-instapay-gateway' ) );
		} elseif ( 'REJECTED' === $status && $order->has_status( array( 'pending', 'on-hold' ) ) ) {
			$sessions = self::session_ids( $order );
			if ( end( $sessions ) === $session_id ) {
				$order->update_status( 'failed', __( 'InstaPay payment was rejected in the gateway dashboard.', 'nexora-instapay-gateway' ) );
			}
		}
	}

	/** @return array|WP_Error Decoded answer. */
	private function request( $method, $path, $body = null ) {
		$response = wp_remote_request(
			untrailingslashit( $this->get_option( 'gateway_url' ) ) . $path,
			array(
				'method'      => $method,
				'timeout'     => 20,
				'redirection' => 0,
				'headers'     => array(
					'Authorization' => 'Bearer ' . $this->get_option( 'api_key' ),
					'Content-Type'  => 'application/json',
				),
				'body'        => null === $body ? null : wp_json_encode( $body ),
			)
		);
		if ( is_wp_error( $response ) ) {
			return $response;
		}
		$code   = wp_remote_retrieve_response_code( $response );
		$result = json_decode( wp_remote_retrieve_body( $response ), true );
		if ( $code < 200 || $code > 299 || ! is_array( $result ) ) {
			$message = is_array( $result ) && ! empty( $result['error'] ) ? (string) $result['error'] : 'HTTP ' . $code;
			return new WP_Error( 'nexora_instapay', $message );
		}
		return $result;
	}
}
