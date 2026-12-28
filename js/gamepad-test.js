const $ = q => document.querySelector(q);

window.addEventListener('load', e => {
	const datap = $('#data');
	const buttons = ['X', 'A', 'B', 'Y', null, null, null, null, 'Select', 'Start'];

	function loop() {
		datap.innerHTML = '';

		const gamepads = navigator.getGamepads();
		if (!gamepads[0]) {
			requestAnimationFrame(loop);
			return;
		}

		const gp = gamepads[0];
		for (let i=0; i<buttons.length; i++) {
			if (gp.buttons[i].pressed) {
				const text = document.createElement('div');
				text.innerText = buttons[i] + ' pressed';
				datap.appendChild(text);
			}
		}

		if (gp.axes[0] == '-1') {
			const text = document.createElement('div');
			text.innerText = 'left';
			datap.appendChild(text);
		}
		if (gp.axes[0] == '1') {
			const text = document.createElement('div');
			text.innerText = 'right';
			datap.appendChild(text);
		}
		if (gp.axes[1] == '-1') {
			const text = document.createElement('div');
			text.innerText = 'up';
			datap.appendChild(text);
		}
		if (gp.axes[1] == '1') {
			const text = document.createElement('div');
			text.innerText = 'down';
			datap.appendChild(text);
		}

		requestAnimationFrame(loop);
	}

	requestAnimationFrame(loop);
});
