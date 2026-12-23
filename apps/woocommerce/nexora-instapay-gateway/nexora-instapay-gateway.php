<?php
/**
 * Plugin Name: Nexora Open Gateway for InstaPay
 * Plugin URI: https://github.com/NexoraAgency-EG/instapay-gateway
 * Description: Accept InstaPay transfers in WooCommerce through your own InstaPay Open Gateway. Not an official InstaPay product.
 * Version: 1.0.0
 * Author: Nexora Agency
 * Author URI: https://nexora-portal.com/
 * License: PolyForm-Noncommercial-1.0.0
 * Requires at least: 6.5
 * Requires PHP: 7.4
 * Requires Plugins: woocommerce
 * Text Domain: nexora-instapay-gateway
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'before_woocommerce_init',
	static function () {
		if ( class_exists( \Automattic\WooCommerce\Utilities\FeaturesUtil::class ) ) {
			\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'custom_order_tables', __FILE__, true );
			\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'cart_checkout_blocks', __FILE__, true );
		}
	}
);

add_action(
	'plugins_loaded',
	static function () {
		if ( ! class_exists( 'WC_Payment_Gateway' ) ) {
			return;
		}
		require_once __DIR__ . '/class-nexora-instapay-gateway.php';

		add_filter(
			'woocommerce_payment_gateways',
			static function ( $gateways ) {
				$gateways[] = 'Nexora_InstaPay_Gateway';
				return $gateways;
			}
		);
		add_action( 'woocommerce_api_' . Nexora_InstaPay_Gateway::ID, array( 'Nexora_InstaPay_Gateway', 'receive_webhook' ) );
	}
);

add_action(
	'woocommerce_blocks_loaded',
	static function () {
		if ( ! class_exists( \Automattic\WooCommerce\Blocks\Payments\Integrations\AbstractPaymentMethodType::class ) ) {
			return;
		}
		require_once __DIR__ . '/class-nexora-instapay-blocks.php';
		add_action(
			'woocommerce_blocks_payment_method_type_registration',
			static function ( $registry ) {
				$registry->register( new Nexora_InstaPay_Blocks() );
			}
		);
	}
);

add_filter(
	'plugin_action_links_' . plugin_basename( __FILE__ ),
	static function ( $links ) {
		$url = admin_url( 'admin.php?page=wc-settings&tab=checkout&section=nexora_instapay' );
		array_unshift( $links, '<a href="' . esc_url( $url ) . '">' . esc_html__( 'Settings', 'nexora-instapay-gateway' ) . '</a>' );
		return $links;
	}
);
