( function () {
	const settings = window.wc.wcSettings.getSetting( 'nexora_instapay_data', {} );
	const text = ( value ) => window.wp.htmlEntities.decodeEntities( value || '' );
	const el = window.wp.element.createElement;
	const title = text( settings.title ) || 'InstaPay';
	const content = el( 'p', null, text( settings.description ) );

	window.wc.wcBlocksRegistry.registerPaymentMethod( {
		name: 'nexora_instapay',
		label: el( 'span', null, title ),
		ariaLabel: title,
		content,
		edit: content,
		canMakePayment: () => true,
		supports: { features: settings.supports || [ 'products' ] },
	} );
} )();
