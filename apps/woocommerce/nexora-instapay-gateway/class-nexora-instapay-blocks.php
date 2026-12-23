<?php
defined( 'ABSPATH' ) || exit;

use Automattic\WooCommerce\Blocks\Payments\Integrations\AbstractPaymentMethodType;

/** Shows the payment method in the block-based checkout. */
final class Nexora_InstaPay_Blocks extends AbstractPaymentMethodType {
	protected $name = 'nexora_instapay';

	private function gateway() {
		return WC()->payment_gateways()->payment_gateways()[ $this->name ] ?? null;
	}

	public function initialize() {
		$this->settings = get_option( 'woocommerce_nexora_instapay_settings', array() );
	}

	public function is_active() {
		$gateway = $this->gateway();
		return $gateway && $gateway->is_available();
	}

	public function get_payment_method_script_handles() {
		wp_register_script(
			'nexora-instapay-blocks',
			plugins_url( 'blocks.js', __FILE__ ),
			array( 'wc-blocks-registry', 'wc-settings', 'wp-element', 'wp-html-entities' ),
			'1.0.0',
			true
		);
		return array( 'nexora-instapay-blocks' );
	}

	public function get_payment_method_data() {
		$gateway = $this->gateway();
		return array(
			'title'       => $gateway ? $gateway->title : 'InstaPay',
			'description' => $gateway ? $gateway->description : '',
			'supports'    => $gateway ? $gateway->supports : array( 'products' ),
		);
	}
}
