import {$, $$, Point, Rect} from './util.js';
import {Sounds} from './sounds.js';

// Debug
let actorId = 0;
let begin = false;

const FRAME_TIME = 30;		// Frame time in ms
const G = 1.5;				// Acceleration due to gravity
const FAR_AWAY = 1000;		// Tick optimization, how far away from edge of the screen to stop update
const N_CLOUDS_START = 10;	// How many clouds we start with
const N_CLOUDS = 12;		// Spawn up to this many clouds beyond left edge
const PALETTE_CENTER_X = 1120;	// Center of palette
const PALETTE_TOP_Y = 20;		// Margin from top and bottom to palette
const PALETTE_IMG_SIZE = 64;	// Max dimension of palette element
const PALETTE_WIDTH = 100;	// Width of the palette strip
const PALETTE_Y_PAD = 10;	// Padding on either end of palette element
const ZIGGY_DX = 2;			// Ziggy moves this fast per frame
const ZIGGY_DY = 1;
const ZIGGY_X_RADIUS = 200; // Ziggy travels twice this many pixels in x
const ZIGGY_Y_RADIUS = 15;	// Ziggy travels twice this many pixels in y
const ZIGGY_X_TO = ZIGGY_X_RADIUS/ZIGGY_DX + 50;	// Make sure ziggy doesn't get stuck (timeout)
const DAMAGE_BLINK_T = 5;	// Frames to blink on off for taking damage
const DAMAGE_INV_T = 60;	// Invulnerable frames while can't take more damage
const START_LIFE = 3;		// Lives you start with
const MAX_LIFE = 5;			// Max lives
const HEART_SIZE = 32;		// HUD heart width
const HEART_PAD = 10;		// HUD heart padding
const HEART_TIME = 5;		// Heart exploding animation time
const COIN_SPEED = 15;		// How fast collected coins jump up
const COIN_SIZE = 40;		// HUD coin width
const BOMB_VX = 20;			// Bomb release speed in x
const BOMB_VY = 10;			// Bomb release speed in y
const EXPLOSION_TIME = 8;	// Time it takes for explosion to reach its largest size
const EXPLOSION_SIZE = 2.5;	// How much larger is explosion than its image
const ORANGE_TIME = 100;	// Milliseconds for coins to spawn from orange box
const ORANGE_DX = 20;		// Spread in coin shower x coordinate
const GREEN_VY = 10;		// Speed crate is pushed up out of green box
const GREEN_VX = 5;			// Speed crate is pushed to the side (random direction)
const RED_RAISE_DY = 2;		// Speed bomb is raised every interval time
const RED_RAISE_INTS = 10;	// Number of intervals bomb is raised
const RED_RAISE_INT = 30;	// Milliseconds bomb is raised dy
const BLUE_VY = 10;			// Speed mushroom man is pushed up out of the blue box
const PIPE_TO = 40;			// Frames to swallow player in pipe
const PIPE_CENTER_OFFSET = 5;	// Wiggle room for player to get to the center of the pipe
const PIPE_DX = 2;			// Speed to move player to center
const BUTTON_SIZE = 32;		// Pixel size of button text
const BUTTON_FG = '#fff';	// Color of button foreground
const BUTTON_BG = '#74f';	// Color of button background
const BUTTON_BORDER = '#41a';	// Border color of buttons
const BUTTON_BORDER_WIDTH = 2;	// Width of button border
const BUTTON_PAD = 12;		// Padding around text in button
const TEXT_FG = '#f81';		// Label text color in menu
const TEXT_SIZE = 42;		// Size of text in menu

// Gamepad presets
const BUTTON_A = [1, 1];
const BUTTON_B = [2, 0];
const BUTTON_X = [0, 3];
const BUTTON_Y = [3, 2];
const BUTTON_START = [9, 9];

function leftPressed(gp, preset) {
	if (preset == 0) {
		return gp.axes[0] == -1;
	} else if (preset == 1) {
		return gp.buttons[14] ? gp.buttons[14].pressed : false;
	}
}

function rightPressed(gp, preset) {
	if (preset == 0) {
		return gp.axes[0] == 1;
	} else if (preset == 1) {
		return gp.buttons[15] ? gp.buttons[15].pressed : false;
	}
}

function upPressed(gp, preset) {
	if (preset == 0) {
		return gp.axes[1] == -1;
	} else if (preset == 1) {
		return gp.buttons[12] ? gp.buttons[12].pressed : false;
	}
}

function downPressed(gp, preset) {
	if (preset == 0) {
		return gp.axes[1] == 1;
	} else if (preset == 1) {
		return gp.buttons[13] ? gp.buttons[13].pressed : false;
	}
}

// For terrain snapping to grid
function locStr(p) {
	return p.x + ',' + p.y;
}

// Slightly inefficient collision detection (don't remember corners)
function overlaps(item1, item2) {
	// I'm actually not sure that the "fast path" is any faster
	const d = item1.rect.topLeft.sub(item2.rect.topLeft).mag();
	const dMax = item1.rect.hypot + item2.rect.hypot;
	if (d > dMax) {
		return false;
	}
	// Since the slow path is so simple
	const c1 = item1.corners;
	const c2 = item2.corners;
	for (let i=0; i<4; i++) {
		if (item1.rect.contains(c2[i])) {
			return true;
		}
		if (item2.rect.contains(c1[i])) {
			return true;
		}
	}
	return false;
}

// Check whether we need to turn off vx or vy, by setting
// One of them to zero
// Eliminates wall-hanging problem
function obstacleInPath(actor, obstacle, origTopLeft, vx, vy) {
	const sav = actor.rect.topLeft.clone();
	actor.rect.topLeft = origTopLeft.clone();
	actor.rect.topLeft.x += vx;
	actor.rect.topLeft.y += vy;
	const collides = overlaps(actor, obstacle);
	actor.rect.topLeft = sav;
	return collides;
}

// If we move and detect a collision, move us back to just touching
function walkBack(actor, obstacle, origTopLeft) {
	// We have already moved back enough from another collider
	if (!overlaps(actor, obstacle)) {
		return;
	}
	// Check which velocities to turn off
	if (obstacleInPath(actor, obstacle, origTopLeft, actor.vx, 0)) {
		actor.vx = 0;
	}
	if (obstacleInPath(actor, obstacle, origTopLeft, 0, actor.vy)) {
		actor.vy = 0;
	}
	const d = actor.rect.topLeft.sub(origTopLeft);
	const a = d.mag();
	// We're packed closely
	if (a < 0.01) {
		return;
	}
	const dd = d.scale(-0.5/a);
	let diff;
	do {
		actor.rect.topLeft = actor.rect.topLeft.add(dd);
		diff = actor.rect.topLeft.sub(origTopLeft);
	} while (overlaps(actor, obstacle));
	if (diff.dot(dd) > 0) {
		actor.rect.topLeft = origTopLeft;
	}
}

class Label {
	constructor(topLeft, text, size, color) {
		this.text = text;
		this.size = size;
		this.color = color;
		const canvas = document.createElement('canvas');
		const ctx = canvas.getContext('2d');
		ctx.font = 'bold ' + size + 'px sans';
		const tm = ctx.measureText(text);
		const x = topLeft.x;
		const y = topLeft.y + tm.actualBoundingBoxAscent;
		const w = tm.width;
		const h = tm.actualBoundingBoxAscent + tm.actualBoundingBoxDescent;
		this.rect = new Rect(new Point(x, topLeft.y), w, h);
		this.y = y;
	}

	draw(ctx) {
		ctx.save();
		ctx.font = 'bold ' + this.size + 'px sans';
		ctx.fillStyle = this.color;
		ctx.fillText(this.text, this.rect.topLeft.x, this.y);
		ctx.strokeStyle = BUTTON_BORDER;
		ctx.lineWidth = 1;
		ctx.strokeText(this.text, this.rect.topLeft.x, this.y);
		ctx.restore();
	}
}

class Button {
	constructor(topLeft, text, size, color, clickCb) {
		const labTopLeft = new Point(topLeft.x + BUTTON_PAD, topLeft.y + BUTTON_PAD);
		this.label = new Label(labTopLeft, text, size, BUTTON_FG);
		this.color = BUTTON_BG;
		this.clickCb = clickCb;
		this.rect = new Rect(topLeft, 
			this.label.rect.width + 2*BUTTON_PAD,
			this.label.rect.height + 2*BUTTON_PAD);
		this.visible = true;
	}

	click(p) {
		if (this.rect.contains(p)) {
			if (this.clickCb) {
				this.clickCb();
			}
			return true;
		}
		return false;
	}

	draw(ctx) {
		if (!this.visible) {
			return;
		}
		ctx.fillStyle = this.color;
		ctx.strokeStyle = BUTTON_BORDER;
		ctx.lineWidth = BUTTON_BORDER_WIDTH;
		ctx.fillRect(this.rect.topLeft.x, this.rect.topLeft.y, this.rect.width, this.rect.height);
		ctx.strokeRect(this.rect.topLeft.x, this.rect.topLeft.y, this.rect.width, this.rect.height);
		this.label.draw(ctx);
	}

	mousemove(p) {
		if (this.rect.contains(p)) {
			this.label.color = BUTTON_BG;
			this.color = BUTTON_FG;
		} else {
			this.label.color = BUTTON_FG;
			this.color = BUTTON_BG;
		}
	}

	mouseout() {
		this.label.color = BUTTON_FG;
		this.color = BUTTON_BG;
	}
}

class SunBackground {
	constructor(params, grid) {
		this.grid = grid;
		this.center = params.center;
		this.r = params.r;
		this.rayTheta = params.rayTheta;
		this.nRays = params.nRays;
		this.skyColor = params.skyColor;
		this.sunColor = params.sunColor;
		this.rotRate = params.rotRate;
		this.startTheta = 0;
	}

	draw(ctx) {
		ctx.fillStyle = this.skyColor;
		ctx.fillRect(0, 0, this.grid.canvas.width, this.grid.canvas.height);
		ctx.beginPath();
		ctx.fillStyle = this.sunColor;
		ctx.arc(this.center.x, this.center.y, this.r, 0, 2*Math.PI);
		ctx.fill();
		const dTheta = 2*Math.PI/this.nRays;
		for (let i=0; i<this.nRays; i++) {
			ctx.beginPath();
			ctx.moveTo(this.center.x, this.center.y);
			const theta = dTheta*i;
			const ts = this.startTheta+theta-this.rayTheta/2;
			const te = this.startTheta+theta+this.rayTheta/2;
			const xs = this.center.x + 2000*Math.cos(ts);
			const ys = this.center.y + 2000*Math.sin(ts);
			const xe = this.center.x + 2000*Math.cos(te);
			const ye = this.center.y + 2000*Math.sin(te);
			ctx.lineTo(xs, ys);
			ctx.lineTo(xe, ye);
			ctx.lineTo(this.center.x, this.center.y);
			ctx.fill();
		}
	}

	tick() {
		this.startTheta += this.rotRate;
	}
}

class Cloud {
	constructor(topLeft, grid) {
		this.grid = grid;
		this.bot = new Rect(new Point(0,45), 150, 20);
		this.puffs = [
			{x: 0, y: 45, r: 20},
			{x: 30, y: 40, r: 25},
			{x: 60, y: 35, r: 30},
			{x: 90, y: 30, r: 35},
			{x: 120, y: 25, r: 40},
			{x: 150, y: 20, r: 45},
		];
		this.topLeft = topLeft;
		const a = Math.random();
		this.dx = 0.05 + Math.pow(0.5*a, 2);
		this.scale = 0.6 + a;
	}

	draw(ctx) {
		ctx.save();
		ctx.translate(this.topLeft.x, this.topLeft.y);
		ctx.scale(this.scale, this.scale);
		ctx.strokeStyle = '#bbb';
		ctx.lineWidth = 20;
		ctx.strokeRect(this.bot.topLeft.x, this.bot.topLeft.y, this.bot.width, this.bot.height);
		this.puffs.forEach(p => {
			ctx.beginPath();
			ctx.arc(p.x, p.y, p.r, 0, 2*Math.PI);
			ctx.stroke();
		});
		ctx.fillStyle = '#ccc';
		ctx.fillRect(this.bot.topLeft.x, this.bot.topLeft.y, this.bot.width, this.bot.height);
		this.puffs.forEach(p => {
			ctx.beginPath();
			ctx.arc(p.x, p.y, p.r, 0, 2*Math.PI);
			ctx.fill();
		});
		ctx.restore();
	}

	tick() {
		this.topLeft.x += this.dx;
		// Add some margin
		if (this.topLeft.x > this.grid.canvas.width + 100) {
			this.toRemove = true;
		}
	}
}

class Actor {
	constructor(rect, grid, images) {
		this.rect = rect;
		this.grid = grid;
		this.images = images;
		// For terrain only
		this.loc = grid.getLoc(rect.topLeft);
	}

	contains(p) {
		return this.rect.contains(p);
	}

	get corners() {
		return [
			new Point(this.rect.topLeft.x, this.rect.topLeft.y),
			new Point(this.rect.topLeft.x, this.rect.topLeft.y + this.rect.height),
			new Point(this.rect.topLeft.x + this.rect.width, this.rect.topLeft.y + this.rect.height),
			new Point(this.rect.topLeft.x + this.rect.width, this.rect.topLeft.y),
		];
	}

	get locStr() {
		return locStr(this.loc);
	}

	// Jump up and fall down
	die() {
		this.vy = -20;
		this.dead = true;
		// Player will respawn automatically
		if (this instanceof Player) {
			return;
		}
		// Hopefully this isn't dangerous
		setTimeout(() => {
			for (let i=0; i<this.grid.actors.length; i++) {
				if (this.grid.actors[i] == this) {
					this.grid.actors.splice(i, 1);
					break;
				}
			}
		}, 3000);
	}
}

class StoneFloor extends Actor {
	constructor(rect, grid, images) {
		super(rect, grid, images);
	}

	draw(ctx) {
		const left = this.grid.terrain[locStr(new Point(this.loc.x-1, this.loc.y))];
		const right = this.grid.terrain[locStr(new Point(this.loc.x+1, this.loc.y))];
		const above = this.grid.terrain[locStr(new Point(this.loc.x, this.loc.y-1))];
		let offsetX, offsetY;
		let imgName;
		if (above instanceof StoneFloor) {
			imgName = 'stone-floor';
			offsetX = 0;
			offsetY = 1;
		} else if (left instanceof StoneFloor && right instanceof StoneFloor) {
			imgName = 'stone-floor-middle';
			offsetX = 0;
			offsetY = -8;
		} else if (left instanceof StoneFloor) {
			imgName = 'stone-floor-right';
			offsetX = -1;
			offsetY = -8;
		} else if (right instanceof StoneFloor) {
			imgName = 'stone-floor-left';
			offsetX = -4;
			offsetY = -8;
		} else {
			imgName = 'stone-floor-island';
			offsetX = -5;
			offsetY = -8;
		}
		ctx.drawImage(
			this.images[imgName],
			this.rect.topLeft.x - this.grid.topLeft.x + offsetX,
			this.rect.topLeft.y - this.grid.topLeft.y + offsetY,
		)
	}
}

class Bricks extends Actor {
	constructor(rect, grid, images) {
		super(rect, grid, images);
	}

	draw(ctx) {
		const locInt = this.loc.x + this.loc.y;
		let imgName;
		if (locInt % 2 == 0) {
			imgName = 'bricks-1';
		} else {
			imgName = 'bricks-2';
		}
		ctx.drawImage(
			this.images[imgName],
			this.rect.topLeft.x - this.grid.topLeft.x,
			this.rect.topLeft.y - this.grid.topLeft.y,
		);
	}
}

class Lava extends Actor {
	constructor(rect, grid, images) {
		super(rect, grid, images);
		this.timer = Math.floor(100*Math.random());
		this.period = 5;
	}

	draw(ctx) {
		const bit = Math.floor(this.timer / this.period) % 3;
		let img, offsetX, offsetY;
		if (bit == 0) {
			img = this.images['lava-1'];
			offsetX = -12;
			offsetY = -31;
		} else if (bit == 1) {
			img = this.images['lava-2'];
			offsetX = -12;
			offsetY = -36;
		} else {
			img = this.images['lava-3'];
			offsetX = -10;
			offsetY = -35;
		}
		ctx.drawImage(
			img,
			this.rect.topLeft.x - this.grid.topLeft.x + offsetX,
			this.rect.topLeft.y - this.grid.topLeft.y + offsetY,
		);
	}

	tick() {
		this.timer++;
	}
}

// Bump from below to get goodies on top
class QuestionBox extends Actor {
	constructor(rect, grid, images, type) {
		super(rect, grid, images);
		this.type = type ?? 'orange';
		this.coins = Math.ceil(20*Math.random());
	}

	activate() {
		if (this.type == 'used') {
			return;
		}
		if (this.type == 'orange') {
			for (let i=0; i<this.coins; i++) {
				setTimeout(() => {
					const coinImg = this.images['coin'];
					const x = this.rect.topLeft.x + this.rect.width/2 - coinImg.width/2 +
						(Math.random()-0.5)*ORANGE_DX;
					const y = this.rect.topLeft.y - coinImg.height - 2;
					const coin = new Coin(new Rect(new Point(x, y), coinImg.width, coinImg.height),
						this.grid,
						this.images);
					coin.collect();
					this.grid.player.coins++;
					this.grid.powerups.push(coin);
				}, (i+0.5*Math.random())*ORANGE_TIME);
			}
		}
		if (this.type == 'green') {
			const crateImg = this.images['crate-1'];
			const x = this.rect.topLeft.x + this.rect.width/2 - crateImg.width/2;
			const y = this.rect.topLeft.y - crateImg.height - 2;
			const crate = new Crate(new Rect(new Point(x, y), crateImg.width, crateImg.height),
				this.grid,
				this.images);
			crate.vy = -GREEN_VY;
			crate.vx = Math.random() > 0.5 ? -GREEN_VX : GREEN_VX;
			this.grid.actors.push(crate);
		}
		if (this.type == 'red') {
			const bombImg = this.images['bomb'];
			const x = this.rect.topLeft.x + this.rect.width/2 - bombImg.width/2;
			const y = this.rect.topLeft.y - bombImg.height - 2;
			const bomb = new Bomb(new Rect(new Point(x, y), bombImg.width, bombImg.height),
				this.grid,
				this.images);
			this.grid.powerups.push(bomb);
			let timer = 0;
			const task = setInterval(() => {
				bomb.rect.topLeft.y -= RED_RAISE_DY;
				timer++;
				if (timer == RED_RAISE_INTS) {
					clearInterval(task);
				}
			}, RED_RAISE_INT);
		}
		if (this.type == 'blue') {
			const mmImg = this.images['mushroom-man-left'];
			const x = this.rect.topLeft.x + this.rect.width/2 - mmImg.width/2;
			const y = this.rect.topLeft.y - mmImg.height - 2;
			const mm = new MushroomMan(new Rect(new Point(x, y), mmImg.width, mmImg.height),
				this.grid,
				this.images);
			mm.vy = -BLUE_VY;
			this.grid.actors.push(mm);
		}
		this.type = 'used';
	}

	draw(ctx) {
		const img = this.images['qbox-' + this.type];
		ctx.drawImage(img,
			this.rect.topLeft.x - this.grid.topLeft.x,
			this.rect.topLeft.y - this.grid.topLeft.y,
		);
	}
}

class Pipe extends Actor {
	constructor(rect, grid, images, type) {
		super(rect, grid, images);
		this.timer = 0;
		this.activated = false;
	}

	// Swallow up player
	activate() {
		this.activated = true;
		// Remove player from actors
		for (let i=0; i<this.grid.actors.length; i++) {
			if (this.grid.actors[i] == this.grid.player) {
				this.grid.actors.splice(i, 1);
				break;
			}
		}
		this.grid.sounds.play('level-up');
	}

	draw(ctx) {
		if (this.activated) {
			const player = this.grid.player;
			const dy = this.timer / PIPE_TO * player.rect.height;
			const x = player.rect.topLeft.x - this.grid.topLeft.x;
			const y = player.rect.topLeft.y - this.grid.topLeft.y + dy;
			const img = player.right ? this.images['gopher-right'] : this.images['gopher-left'];
			ctx.drawImage(img, x, y);
		}
		const img = this.images['pipe'];
		ctx.drawImage(img,
			this.rect.topLeft.x - this.grid.topLeft.x,
			this.rect.topLeft.y - this.grid.topLeft.y,
		);
	}

	tick() {
		if (this.activated && this.timer < PIPE_TO) {
			this.timer++;
			// Move player to the center of the pipe before swallowing
			const pcx = this.grid.player.rect.topLeft.x + this.grid.player.rect.width/2;
			const cx1 = this.rect.topLeft.x + this.rect.width/2 - PIPE_CENTER_OFFSET;
			const cx2 = this.rect.topLeft.x + this.rect.width/2 + PIPE_CENTER_OFFSET;
			if (pcx < cx1) {
				this.grid.player.right = true;
				this.timer--;
				this.grid.player.rect.topLeft.x += PIPE_DX;
			}
			if (pcx > cx2) {
				this.grid.player.right = false;
				this.timer--;
				this.grid.player.rect.topLeft.x -= PIPE_DX;
			}
		}
		if (this.activated && this.timer == PIPE_TO) {
			if (this.grid.musicPlaying) {
				this.grid.curThemeIdx = (this.grid.curThemeIdx+1) % this.grid.themes.length;
				this.grid.sounds.playMusic(this.grid.themes[this.grid.curThemeIdx]);
			}
			if (this.grid.next) {
				this.grid.loadLevel(this.grid.next);
			} else if (this.grid.name) {
				this.grid.loadLevel(this.grid.name);
			}
		}
	}
}

class Crate extends Actor {
	constructor(rect, grid, images) {
		super(rect, grid, images);
		const randIdx = Math.floor(Math.random()*3);
		this.img = this.images[['crate-1', 'crate-2', 'crate-3'][randIdx]];
		this.vx = 0;
		this.vy = 0;
	}

	draw(ctx) {
		ctx.drawImage(this.img,
			this.rect.topLeft.x - this.grid.topLeft.x,
			this.rect.topLeft.y - this.grid.topLeft.y,
		);
	}

	push(dx) {
		const sav = this.rect.topLeft.clone();
		this.rect.topLeft.x += dx;
		const colliders = this.grid.getColliders(this);
		colliders.forEach(c => walkBack(this, c, sav.clone()));
		if (!this.playingPush) {
			this.grid.sounds.play('crate-push');
			this.playingPush = true;
			setTimeout(() => {
				this.playingPush = false;
			}, 1000);
		}
	}

	tick() {
		const sav = this.rect.topLeft.clone();
		this.vy += G;
		this.rect.topLeft.x += this.vx;
		this.rect.topLeft.y += this.vy;
		const colliders = this.grid.getColliders(this);
		colliders.forEach(c => {
			walkBack(this, c, sav.clone());
			if (c instanceof Lava) {
				this.die();
			}
		});
	}
}

class Powerup extends Actor {
	constructor(rect, grid, images) {
		super(rect, grid, images);
	}
}

class Heart extends Powerup {
	constructor(rect, grid, images) {
		super(rect, grid, images);
		this.img = images['heart'];
		this.timer = 0;
		this.exploding = false;
	}

	draw(ctx) {
		const mult = this.timer / HEART_TIME + 1;
		const w = this.img.width * mult;
		const h = this.img.height * mult;
		let x = this.rect.topLeft.x - this.grid.topLeft.x;
		let y = this.rect.topLeft.y - this.grid.topLeft.y;
		x = x + this.img.width/2 - w/2;
		y = y + this.img.height/2 - h/2;
		ctx.globalAlpha = 2 - mult;
		ctx.drawImage(this.img, x, y, w, h);
		ctx.globalAlpha = 1;
	}

	explode() {
		this.exploding = true;
		this.grid.sounds.play('health');
	}
	
	tick() {
		if (this.exploding) {
			this.timer++;
		}
		if (this.timer >= HEART_TIME) {
			for (let i=0; i<this.grid.powerups.length; i++) {
				if (this.grid.powerups[i] == this) {
					this.grid.powerups.splice(i, 1);
					i--;
				}
			}
		}
	}
}

class Coin extends Powerup {
	constructor(rect, grid, images) {
		super(rect, grid, images);
		this.img = images['coin'];
		this.launching = false;
	}

	collect() {
		this.launching = true;
		this.grid.sounds.play('coin');
	}
	
	draw(ctx) {
		const x = this.rect.topLeft.x - this.grid.topLeft.x;
		const y = this.rect.topLeft.y - this.grid.topLeft.y;
		const w = this.img.width;
		const h = this.img.height;
		ctx.drawImage(this.img, x, y, w, h);
	}

	tick() {
		if (this.launching) {
			this.rect.topLeft.y -= COIN_SPEED;
			const rect = this.grid.screenRectWithBuffer;
			if (!rect.contains(this.rect.topLeft)) {
				for (let i=0; i<this.grid.powerups.length; i++) {
					if (this.grid.powerups[i] == this) {
						this.grid.powerups.splice(i, 1);
						i--;
					}
				}
			}
		}
	}
}

class Bomb extends Powerup {
	constructor(rect, grid, images) {
		super(rect, grid, images);
		this.lit = false;
		this.vx = 0;
		this.vy = 0;
	}

	collect() {
		for (let i=0; i<this.grid.powerups.length; i++) {
			if (this.grid.powerups[i] == this) {
				this.grid.powerups.splice(i, 1);
				break;
			}
		}
	}

	draw(ctx) {
		const img = this.lit ? this.images['bomb-lit'] : this.images['bomb'];
		const x = this.rect.topLeft.x - this.grid.topLeft.x;
		const y = this.rect.topLeft.y - this.grid.topLeft.y;
		ctx.drawImage(img, x, y);
	}

	explode() {
		for (let i=0; i<this.grid.actors.length; i++) {
			if (this.grid.actors[i] == this) {
				this.grid.actors.splice(i, 1);
				break;
			}
		}
		const cx = this.rect.topLeft.x + this.rect.width/2;
		const cy = this.rect.topLeft.y + this.rect.height/2;
		const exp = new Explosion(new Rect(new Point(cx, cy), 1, 1), this.grid, this.images);
		this.grid.powerups.push(exp);
		this.grid.sounds.play('explosion');
	}

	tick() {
		if (!this.lit) {
			return;
		}
		this.vy += G;
		this.rect.topLeft.x += this.vx;
		this.rect.topLeft.y += this.vy;
		const colliders = this.grid.getColliders(this);
		if (colliders.length > 0) {
			this.explode();
		}
	}
}

// Effects are categorized as powerups
class Explosion extends Powerup {
	constructor(rect, grid, images) {
		super(rect, grid, images);
		this.timer = 0;
		this.img = this.images['explosion'];
	}

	draw(ctx) {
		const x = this.rect.topLeft.x - this.grid.topLeft.x;
		const y = this.rect.topLeft.y - this.grid.topLeft.y;
		const w = this.rect.width;
		const h = this.rect.height;
		ctx.drawImage(this.img, x, y, w, h);
	}

	expand() {
		const mult = EXPLOSION_SIZE * this.timer / EXPLOSION_TIME;
		const cx = this.rect.topLeft.x + this.rect.width/2;
		const cy = this.rect.topLeft.y + this.rect.height/2;
		const w = this.img.width*mult;
		const h = this.img.height*mult;
		const x = cx - w/2;
		const y = cy - h/2;
		this.rect = new Rect(new Point(x, y), w, h);
	}

	tick() {
		this.timer++;
		if (this.timer == EXPLOSION_TIME) {
			for (let i=0; i<this.grid.powerups.length; i++) {
				if (this.grid.powerups[i] == this) {
					this.grid.powerups.splice(i, 1);
					return;
				}
			}
		}
		this.expand();
		const colliders = this.grid.getColliders(this);
		for (let i=0; i<colliders.length; i++) {
			if (colliders[i] instanceof Player) {
				colliders[i].takeDamage();
			} else if (colliders[i] instanceof Actor) {
				colliders[i].die();
			}
		}
	}
}

class Plant extends Actor {
	constructor(rect, grid, images) {
		super(rect, grid, images);
		this.vx = 0;
		this.vy = 0;
	}
	
	draw(ctx) {
		ctx.drawImage(this.images['plant'],
			this.rect.topLeft.x - this.grid.topLeft.x,
			this.rect.topLeft.y - this.grid.topLeft.y,
		);
	}

	tick() {
		const sav = this.rect.topLeft.clone();
		this.vy += G;
		this.rect.topLeft.x += this.vx;
		this.rect.topLeft.y += this.vy;
		const colliders = this.grid.getColliders(this);
		colliders.forEach(c => walkBack(this, c, sav.clone()));
	}
}

class Ziggy extends Actor {
	constructor(rect, grid, images) {
		super(rect, grid, images);
		this.dx = Math.random() > 0.5 ? -ZIGGY_DX : ZIGGY_DX;
		this.dy = Math.random() > 0.5 ? -ZIGGY_DY : ZIGGY_DY;
		this.vx = 0;
		this.vy = 0;
		this.xLimLeft = this.rect.topLeft.x - ZIGGY_X_RADIUS;
		this.xLimRight = this.rect.topLeft.x + ZIGGY_X_RADIUS;
		this.yLimTop = this.rect.topLeft.y - ZIGGY_Y_RADIUS;
		this.yLimBot = this.rect.topLeft.y + ZIGGY_Y_RADIUS;
		this.xTimer = 0;
		this.yTimer = 0;
		this.moving = true;
	}

	get img() {
		return this.dx < 0 ?
			this.images['ziggy-left'] :
			this.images['ziggy-right'];
	}
	
	draw(ctx) {
		ctx.drawImage(this.img,
			this.rect.topLeft.x - this.grid.topLeft.x,
			this.rect.topLeft.y - this.grid.topLeft.y,
		);
	}

	tick() {
		// Ziggy needs special dead code because he doesn't use vx and vy directly
		if (this.dead) {
			this.vy += G;
			this.rect.topLeft.x += this.vx;
			this.rect.topLeft.y += this.vy;
			return;
		}
		this.moving = true;
		if (this.rect.topLeft.x < this.xLimLeft) {
			this.dx = Math.abs(this.dx);
			this.xTimer = 0;
		}
		if (this.rect.topLeft.x > this.xLimRight) {
			this.dx = -Math.abs(this.dx);
			this.xTimer = 0;
		}
		if (this.rect.topLeft.y < this.yLimTop) {
			this.dy = Math.abs(this.dy);
		}
		if (this.rect.topLeft.y > this.yLimBot) {
			this.dy = -Math.abs(this.dy);
		}
		if (this.xTimer++ > ZIGGY_X_TO) {
			this.dx = -this.dx;
			this.xTimer = 0;
		}
		this.rect.topLeft.x += this.dx;
		let colliders = this.grid.getColliders(this);
		if (colliders.length > 0) {
			this.moving = false;
			this.rect.topLeft.x -= this.dx;
			colliders.forEach(c => {
				if (c instanceof Player) {
					c.takeDamage();
				}
			});
		}
		this.rect.topLeft.y += this.dy;
		colliders = this.grid.getColliders(this);
		if (colliders.length > 0) {
			this.rect.topLeft.y -= this.dy;
			colliders.forEach(c => {
				// Swooping down on player
				if (c instanceof Player && this.dy > 0) {
					c.takeDamage();
				}
			});
		}
	}
}

class Ferris extends Actor {
	constructor(rect, grid, images) {
		super(rect, grid, images);
		this.dx = Math.random() > 0.5 ? -2 : 2;
		this.vx = 0;
		this.vy = 0;
	}
	
	draw(ctx) {
		ctx.drawImage(this.images['ferris'],
			this.rect.topLeft.x - this.grid.topLeft.x,
			this.rect.topLeft.y - this.grid.topLeft.y,
		);
	}
	
	// Mostly same as Mushroom Man
	tick() {
		this.rect.topLeft.x += this.dx;
		let colliders = this.grid.getColliders(this);
		if (colliders.length > 0) {
			this.rect.topLeft.x -= this.dx;
			this.dx = -this.dx;
			colliders.forEach(c => {
				if (c instanceof Player) {
					c.takeDamage();
				}
			});
			return;
		}
		const sav = this.rect.topLeft.clone();
		this.vx = this.dx;
		this.vy += G;
		this.rect.topLeft.x += this.vx;
		this.rect.topLeft.y += this.vy;
		colliders = this.grid.getColliders(this);
		colliders.forEach(c => {
			walkBack(this, c, sav.clone());
			if (c instanceof Lava) {
				this.die();
			}
			if (c instanceof Player) {
				c.takeDamage();
			}
		});
	}
}

class MushroomMan extends Actor {
	constructor(rect, grid, images) {
		super(rect, grid, images);
		this.dx = Math.random() > 0.5 ? -2 : 2;
		this.vx = 0;
		this.vy = 0;
		this.timer = 0;
		this.up = true;
		this.pushed = false;
	}

	get img() {
		if (this.up) {
			return this.dx < 0 ? 
				this.images['mushroom-man-left'] : 
				this.images['mushroom-man-right'];
		} else {
			return this.dx < 0 ? 
				this.images['mushroom-man-boop-left'] : 
				this.images['mushroom-man-boop-right'];
		}
	}

	boop() {
		this.timer = 120;
		if (!this.up) {
			return;
		}
		this.up = false;
		const imgUp = this.images['mushroom-man-left'];
		const imgDown = this.images['mushroom-man-boop-left'];
		this.rect = new Rect(
			new Point(
				this.rect.topLeft.x, 
				this.rect.topLeft.y + imgUp.height - imgDown.height),
			imgDown.width,
			imgDown.height
		);
		this.grid.sounds.play('boing');
	}

	unboop() {
		if (this.up) {
			return;
		}
		const sav = this.rect.clone();
		const imgUp = this.images['mushroom-man-left'];
		const imgDown = this.images['mushroom-man-boop-left']; 
		this.rect = new Rect(
			new Point(
				this.rect.topLeft.x, 
				this.rect.topLeft.y - imgUp.height + imgDown.height),
			imgUp.width,
			imgUp.height
		);
		const colliders = this.grid.getColliders(this);
		if (colliders.length > 0) {
			this.rect = sav;
			return;
		}
		this.up = true;
		this.pushed = false;
	}

	draw(ctx) {
		ctx.drawImage(this.img,
			this.rect.topLeft.x - this.grid.topLeft.x,
			this.rect.topLeft.y - this.grid.topLeft.y,
		);
	}

	get dxp() {
		if (this.pushed) return 3*this.dx;
		return this.dx;
	}

	push(v) {
		this.pushed = true;
	}

	tick() {
		if (this.timer > 0) {
			this.timer--;
		}
		if (this.timer == 0) {
			this.unboop();
		}
		if (!this.up && !this.pushed) {
			return;
		}
		this.rect.topLeft.x += this.dxp;
		let colliders = this.grid.getColliders(this);
		if (colliders.length > 0) {
			this.rect.topLeft.x -= this.dxp;
			this.dx = -this.dx;
			colliders.forEach(c => {
				if (c instanceof Player && this.up && !this.dead) {
					c.takeDamage();
				}
			});
			return;
		}
		const sav = this.rect.topLeft.clone();
		this.vx = this.dxp;
		this.vy += G;
		this.rect.topLeft.x += this.vx;
		this.rect.topLeft.y += this.vy;
		colliders = this.grid.getColliders(this);
		colliders.forEach(c => {
			walkBack(this, c, sav.clone());
			if (c instanceof Lava) {
				this.die();
			}
		});
	}
}

class Player extends Actor {
	constructor(rect, grid, images) {
		super(rect, grid, images);
		grid.player = this;
		this.right = true;
		this.vx = 0;
		this.vy = 0;
		this.keys = {};
		// Remove any previous players
		for (let i=0; i<grid.actors.length; i++) {
			if (grid.actors[i] instanceof Player) {
				// Clear save timeout
				clearInterval(grid.actors[i].intId);
				grid.actors.splice(i, 1);
				i--;
			}
		}
		// Reset any pipes
		for (const locStr in grid.terrain) {
			const item = grid.terrain[locStr];
			if (item instanceof Pipe) {
				item.activated = false;
				item.timer = 0;
			}
		}
		this.life = START_LIFE;
		this.coins = 0;
		this.bomb = false;
		this.invTimer = 0;
		// End of level
		this.swallowed = false;
		// For respawning on death
		this.lastPast = {rect: this.rect.clone(), life: this.life, vx: 0, vy: 0, bomb: false};
		this.lastCur = {rect: this.rect.clone(), life: this.life, vx: 0, vy: 0, bomb: false};
		this.intId = setInterval(() => {
			const colliders = this.grid.getColliders(this);
			if (this.life > 0 && this.onSurface && colliders.length == 0) {
				this.lastPast = this.lastCur;
				this.lastCur = {
					rect: this.rect.clone(),
					life: this.life,
					vx: this.vx,
					vy: this.vy,
					bomb: this.bomb,
				};
			}
		}, 5000);
	}

	die() {
		super.die();
		this.life = 0;
		setTimeout(() => {
			this.rect = this.lastPast.rect.clone();
			this.life = this.lastPast.life;
			this.vx = this.lastPast.vx;
			this.vy = this.lastPast.vy;
			this.bomb = this.lastPast.bomb;
			this.dead = false;
		}, 3000);
	}

	takeDamage() {
		if (this.life == 0 || this.invTimer > 0) {
			return;
		}
		this.invTimer = DAMAGE_INV_T;
		this.life--;
		if (this.life == 0) {
			this.die();
		}
		this.grid.sounds.play('ouch');
	}

	draw(ctx) {
		if (this.invTimer > 0 && this.invTimer % DAMAGE_BLINK_T > DAMAGE_BLINK_T/2) {
			return;
		}
		const img = this.right ? this.images['gopher-right'] : this.images['gopher-left'];
		ctx.drawImage(img,
			this.rect.topLeft.x - this.grid.topLeft.x,
			this.rect.topLeft.y - this.grid.topLeft.y,
		);
		if (this.bomb) {
			const bomb = this.images['bomb-lit'];
			const x = this.rect.topLeft.x - this.grid.topLeft.x + this.rect.width/2 - bomb.width/2;
			const y = this.rect.topLeft.y - this.grid.topLeft.y - bomb.height - 5;
			ctx.drawImage(bomb, x, y);
		}
	}

	keydown(e) {
		if (!['w', 'a', 's', 'd', ' ', 'e'].includes(e.key)) {
			return false;
		}
		this.keys[e.key] = true;
		return true;
	}

	keyup(e) {
		delete this.keys[e.key];
	}

	move(dx, dy) {
		if (dx != 0) {
			this.vx = dx;
			this.right = dx > 0;
		}
		if (dy != 0) {
			this.vy = dy;
		}
		const sav = this.rect.topLeft.clone();
		this.rect.topLeft.x += dx;
		this.rect.topLeft.y += dy;
		// Push crates
		let colliders = this.grid.getColliders(this);
		colliders.forEach(c => {
			if (c instanceof Crate) {
				c.push(dx);
			}
		});
		// Pull crates
		// Add colliders check to stop from getting stuck in crate
		if (this.keys[' '] && dx != 0 && colliders.length == 0) {
			this.rect.topLeft.x -= 2*dx;
			const col2 = this.grid.getColliders(this);
			// Don't get in the way of the crate
			this.rect.topLeft.x += 2*dx;
			col2.forEach(c => {
				if (c instanceof Crate) {
					c.push(dx);
				}
			});
		}
		colliders = this.grid.getColliders(this);
		colliders.forEach(c => walkBack(this, c, sav.clone()));
	}

	get surface() {
		const sav = this.rect.topLeft.clone();
		this.rect.topLeft.y += 1;
		const colliders = this.grid.getColliders(this);
		this.rect.topLeft = sav;
		return colliders;
	}

	get onSurface() {
		return this.surface.length > 0;
	}

	get ziggy() {
		const sav = this.rect.topLeft.clone();
		this.rect.topLeft.y += 1;
		const colliders = this.grid.getColliders(this);
		this.rect.topLeft = sav;
		if (colliders.length == 1 && colliders[0] instanceof Ziggy) {
			return colliders[0];
		}
		return null;
	}

	tick() {
		if (this.swallowed) {
			return;
		}
		if (this.invTimer > 0) {
			this.invTimer--;
		}
		const os = this.onSurface;
		if (os) {
			const colliders = this.surface;
			for (let i=0; i<colliders.length; i++) {
				if (colliders[i] instanceof Pipe) {
					colliders[i].activate();
					this.swallowed = true;
					return;
				}
			}
		}
		if (this.keys['a']) {
			this.move(-5, 0);
		}
		if (this.keys['d']) {
			this.move(5, 0);
		}
		// Clear tangential velocity
		if (!this.keys['a'] && !this.keys['d'] && os) {
			this.vx = 0;
		}
		if (this.keys['w'] && os) {
			this.move(0, -16);
		}
		// Check if throwing bomb
		if (this.keys['e'] && this.bomb) {
			this.throwBomb();
		}
		// Check if on top of Ziggy
		const ziggy = this.ziggy;
		if (ziggy && ziggy.moving) {
			this.rect.topLeft.x += ziggy.dx;
		}
		const sav = this.rect.topLeft.clone();
		// Split collisions into x and y to prevent
		// Hang while pushing crate
		this.rect.topLeft.x += this.vx;
		let colliders = this.grid.getColliders(this);
		colliders.forEach(c => {
			walkBack(this, c, sav.clone());
			if (c instanceof MushroomMan) {
				if (!c.up) {
					c.push(this.vx);
				} else if (!c.dead) {
					this.takeDamage();
				}
			}
			if (c instanceof Ziggy || c instanceof Plant || c instanceof Ferris) {
				if (!c.dead) {
					this.takeDamage();
				}
			}
			if (c instanceof Lava) {
				this.die();
			}
		});
		this.vy += G;
		this.rect.topLeft.y += this.vy;
		colliders = this.grid.getColliders(this);
		colliders.forEach(c => {
			walkBack(this, c, sav.clone());
			if (c instanceof MushroomMan) {
				c.boop();
			}
			if (c instanceof Lava) {
				this.die();
			}
			if (c instanceof Plant || c instanceof Ferris) {
				if (!c.dead) {
					this.takeDamage();
				}
			}
			// Only allow activation from the bottom
			if (c instanceof QuestionBox && this.rect.topLeft.y > (c.rect.topLeft.y + c.rect.height)) {
				c.activate();
			}
		});
		// Consider collisions with powerups
		for (let i=0; i<this.grid.powerups.length; i++) {
			// Don't collect stuff if we're dead
			if (this.dead) {
				break;
			}
			const pu = this.grid.powerups[i];
			if (overlaps(this, pu)) {
				if (pu instanceof Heart && !pu.exploding && this.life < MAX_LIFE) {
					pu.explode();
					this.life++;
				}
				if (pu instanceof Coin && !pu.launching) {
					pu.collect();
					this.coins++;
				}
				// Lit bombs are actors
				if (pu instanceof Bomb && !this.bomb) {
					pu.collect();
					this.bomb = true;
				}
			}
		}
	}

	// We check for this.bomb in tick()
	throwBomb() {
		this.bomb = false;
		const bombImg = this.images['bomb-lit'];
		const x = this.rect.topLeft.x + this.rect.width/2 - bombImg.width/2;
		const y = this.rect.topLeft.y - bombImg.height - 5;
		const rect = new Rect(new Point(x, y), bombImg.width, bombImg.height);
		const bomb = new Bomb(rect, this.grid, this.images);
		bomb.lit = true;
		bomb.vx = this.right ? BOMB_VX : -BOMB_VX;
		bomb.vy = -BOMB_VY;
		this.grid.actors.push(bomb);
	}
}

// Stringify in save callback method
function actorToObj(actor) {
	let obj = {};
	if (actor instanceof StoneFloor) {
		obj = {type: 'stone-floor', rect: actor.rect};
	} else if (actor instanceof Bricks) {
		obj = {type: 'bricks', rect: actor.rect};
	} else if (actor instanceof Lava) {
		obj = {type: 'lava', rect: actor.rect};
	} else if (actor instanceof QuestionBox) {
		if (actor.type == 'orange') {
			obj = {type: 'qbox-orange', coins: actor.coins, rect: actor.rect};
		} else if (actor.type == 'green') {
			obj = {type: 'qbox-green', rect: actor.rect};
		} else if (actor.type == 'red') {
			obj = {type: 'qbox-red', rect: actor.rect};
		} else if (actor.type == 'blue') {
			obj = {type: 'qbox-blue', rect: actor.rect};
		} else if (actor.type == 'used') {
			obj = {type: 'qbox-used', rect: actor.rect};
		}
	} else if (actor instanceof Pipe) {
		obj = {type: 'pipe', rect: actor.rect};
	} else if (actor instanceof Crate) {
		obj = {type: 'crate', rect: actor.rect};
	} else if (actor instanceof Player) {
		obj = {type: 'gopher', rect: actor.rect};
	} else if (actor instanceof MushroomMan) {
		obj = {type: 'mushroom-man', rect: actor.rect};
	} else if (actor instanceof Ziggy) {
		obj = {type: 'ziggy', rect: actor.rect};
	} else if (actor instanceof Heart) {
		obj = {type: 'heart', rect: actor.rect};
	} else if (actor instanceof Coin) {
		obj = {type: 'coin', rect: actor.rect};
	} else if (actor instanceof Plant) {
		obj = {type: 'plant', rect: actor.rect};
	} else if (actor instanceof Bomb) {
		obj = {type: 'bomb', rect: actor.rect};
	} else if (actor instanceof Ferris) {
		obj = {type: 'ferris', rect: actor.rect};
	}
	return obj;
}

// json is an object not a string value
function loadActorObj(obj, grid, images) {
	// All the terrain
	if (obj.type == 'stone-floor') {
		const item = new StoneFloor(
			new Rect(new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 64, 64),
			grid,
			images);
		grid.addTerrain(item);
	} else if (obj.type == 'bricks') {
		const item = new Bricks(
			new Rect(new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 64, 64),
			grid,
			images);
		grid.addTerrain(item);
	} else if (obj.type == 'lava') {
		const item = new Lava(
			new Rect(new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 64, 64),
			grid,
			images);
		grid.addTerrain(item);
	} else if (obj.type.substr(0,4) == 'qbox') {
		const type = obj.type.split('-')[1];
		const item = new QuestionBox(
			new Rect(new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 64, 64),
			grid,
			images, 
			type);
		// Only for orange qbox
		item.coins = obj.coins;
		grid.addTerrain(item);
	} else if (obj.type == 'pipe') {
		const item = new Pipe(
			new Rect(new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 64, 128),
			grid,
			images);
		grid.addTerrain(item);
	
	// All the mobile actors and powerups
	} else if (obj.type == 'crate') {
		const crate = new Crate(
			new Rect(
				new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 
				obj.rect.width,
				obj.rect.height),
			grid,
			images);
		grid.addActor(crate);
	} else if (obj.type == 'gopher') {
		// Since this is new level assume default values for everything
		// On next level the load code will change life and coins
		const player = new Player(
			new Rect(
				new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 
				obj.rect.width,
				obj.rect.height),
			grid,
			images);
		grid.addActor(player);
	} else if (obj.type == 'mushroom-man') {
		const mm = new MushroomMan(
			new Rect(
				new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 
				obj.rect.width,
				obj.rect.height),
			grid,
			images);
		grid.addActor(mm);
	} else if (obj.type == 'ziggy') {
		const z = new Ziggy(
			new Rect(
				new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 
				obj.rect.width,
				obj.rect.height),
			grid,
			images);
		grid.addActor(z);
	} else if (obj.type == 'heart') {
		const h = new Heart(
			new Rect(
				new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 
				obj.rect.width,
				obj.rect.height),
			grid,
			images);
		grid.addActor(h, true);
	} else if (obj.type == 'coin') {
		const c = new Coin(
			new Rect(
				new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 
				obj.rect.width,
				obj.rect.height),
			grid,
			images);
		grid.addActor(c, true);
	} else if (obj.type == 'plant') {
		const p = new Plant(
			new Rect(
				new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 
				obj.rect.width,
				obj.rect.height),
			grid,
			images);
		grid.addActor(p);
	} else if (obj.type == 'bomb') {
		const b = new Bomb(
			new Rect(
				new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 
				obj.rect.width,
				obj.rect.height),
			grid,
			images);
		grid.addActor(b, true);
	} else if (obj.type == 'ferris') {
		const f = new Ferris(
			new Rect(
				new Point(obj.rect.topLeft.x, obj.rect.topLeft.y), 
				obj.rect.width,
				obj.rect.height),
			grid,
			images);
		grid.addActor(f);
	}
}

class Minimap {
	constructor(grid) {
		this.grid = grid;
		this.topLeft = new Point(20,20);
		this.rect = new Rect(this.topLeft, 200, 100);
	}

	draw(ctx) {
		// Draw box outline
		ctx.fillStyle = '#000';
		ctx.globalAlpha = 0.2;
		ctx.fillRect(this.topLeft.x, this.topLeft.y, this.rect.width, this.rect.height);
		ctx.globalAlpha = 1;	
		ctx.strokeStyle = '#000';
		ctx.lineWidth = 2;
		ctx.strokeRect(this.topLeft.x, this.topLeft.y, this.rect.width, this.rect.height);
		// Draw outline of grid view
		const x = this.topLeft.x + this.rect.width/2 - this.grid.canvas.width/2/32;
		const y = this.topLeft.y + this.rect.height/2 - this.grid.canvas.height/2/32;
		const w = this.grid.canvas.width/32;
		const h = this.grid.canvas.height/32;
		ctx.strokeStyle = '#000';
		ctx.lineWidth = 1;
		ctx.strokeRect(x, y, w, h);

		// Helper
		const self = this;
		function draw(item) {
			const x = (item.rect.topLeft.x 
				- self.grid.topLeft.x 
				- self.grid.canvas.width/2)/32 
				+ self.rect.width/2
				+ self.topLeft.x;
			const y = (item.rect.topLeft.y 
				- self.grid.topLeft.y
				- self.grid.canvas.height/2)/32 
				+ self.rect.height/2
				+ self.topLeft.y;
			let fs = '#fff';
			if (item instanceof StoneFloor) {
				fs = '#222';
			} else if (item instanceof Bricks) {
				fs = '#d00';
			} else if (item instanceof Crate) {
				fs = '#e0bd61';
			}
			ctx.fillStyle = fs;
			ctx.fillRect(x, y, 2, 2);
		}

		// Draw pixels
		for (const locStr in this.grid.terrain) {
			const item = this.grid.terrain[locStr];
			draw(item);
		}
		this.grid.actors.forEach(a => draw(a));
	}
}

class Grid {
	constructor(canvas, images, editing) {
		this.canvas = canvas;
		this.images = images;
		this.topLeft = new Point(0,0);
		this.blockSize = 64;
		this.moveSize = 16; // Should be factor of blockSize
		this.terrain = {};
		this.actors = [];
		this.powerups = [];
		this.clouds = [];
		this.bg = new SunBackground({
			center: new Point(800, 200),
			r: 150,
			sunColor: '#dd3',
			skyColor: '#98f',
			nRays: 10,
			rayTheta: Math.PI/10,
			rotRate: 0.0005,
		}, this);
		for (let i=0; i<N_CLOUDS_START; i++) {
			this.addCloud();
		}
		this.editing = editing ?? true;
		// Sounds
		this.sounds = new Sounds();
		this.sounds.loadMusic('Overworld', './sounds/01-Overworld-theme.mp3');
		this.sounds.loadMusic('Level2', './sounds/02-Level-2.mp3');
		this.sounds.loadMusic('Cloud', './sounds/03-Cloud-theme.mp3');
		this.sounds.loadMusic('Underworld', './sounds/04-Underworld-theme.mp3');
		this.themes = ['Overworld', 'Level2', 'Cloud', 'Underworld'];
		this.curThemeIdx = 0;
		this.musicPlaying = false;
		this.sounds.load('coin', './sounds/effects/coin.flac');
		this.sounds.load('crate-push', './sounds/effects/crate-push.wav');
		this.sounds.load('boing', './sounds/effects/boing.wav');
		this.sounds.load('explosion', './sounds/effects/explosion.wav');
		this.sounds.load('level-up', './sounds/effects/level-up.mp3');
		this.sounds.load('ouch', './sounds/effects/ouch.mp3');
		this.sounds.load('health', './sounds/effects/health.wav');
		// For restarting level
		this.savCoins = 0;
		this.savLife = 3;
		this.savBomb = false;
	}

	addCloud(offscreen) {
		let p, good=false;
		outer:
		for (let n=0; n<20; n++) {
			const x = offscreen ? -300 : Math.random()*this.canvas.width;
			const y = Math.random()*2*this.canvas.height/3;
			p = new Point(x, y);
			for (let i=0; i<this.clouds.length; i++) {
				const item = this.clouds[i];
				if (item.topLeft.dist(p) < 200) {
					continue outer;
				}
			}
			good = true
			break;
		}
		if (good) {
			this.clouds.push(new Cloud(p, this));
			this.clouds.sort((a,b) => {
				return a.scale - b.scale;
			});
		}
	}

	addActor(actor, powerup) {
		// Check whether we overlap with anything
		// Terrain
		for (const locStr in this.terrain) {
			const item = this.terrain[locStr];
			if (overlaps(actor, item)) {
				return false;
			}
		}
		// Actors
		for (let i=0; i<this.actors.length; i++) {
			if (overlaps(actor, this.actors[i])) {
				return false;
			}
		}
		// Powerups
		for (let i=0; i<this.powerups.length; i++) {
			if (overlaps(actor, this.powerups[i])) {
				return false;
			}
		}
		if (powerup) {
			this.powerups.push(actor);
		} else {
			this.actors.push(actor);
		}
		return true;
	}

	// Item must be constructed with grid
	addTerrain(item) {
		// Check overlap with actors
		for (let i=0; i<this.actors.length; i++) {
			if (overlaps(item, this.actors[i])) {
				return false;
			}
		}
		// Overplace existing terrain
		this.terrain[item.locStr] = item;
		return true;
	}

	// Special method for determining if actor is close to being on screen
	contains(item, rect) {
		const cs = item.corners;
		for (let i=0; i<4; i++) {
			if (rect.contains(cs[i])) {
				return true;
			}
		}
		return false;
	}

	draw() {
		const ctx = this.canvas.getContext('2d');
		// Draw background
		this.bg.draw(ctx);
		this.clouds.forEach(b => b.draw(ctx));
		// Draw the grid
		if (this.editing) {
			const xMod = this.topLeft.x % this.blockSize;
			const yMod = this.topLeft.y % this.blockSize;
			for (let x = -xMod; x < this.canvas.width; x += this.blockSize) {
				ctx.strokeStyle = '#33a';
				ctx.lineWidth = 1;
				ctx.beginPath();
				ctx.moveTo(x, 0);
				ctx.lineTo(x, this.canvas.height);
				ctx.stroke();
			}
			for (let y = -yMod; y < this.canvas.height; y += this.blockSize) {
				ctx.strokeStyle = '#33a';
				ctx.lineWidth = 1;
				ctx.beginPath();
				ctx.moveTo(0, y);
				ctx.lineTo(this.canvas.width, y);
				ctx.stroke();
			}
		}
		// Draw terrain
		for (const locStr in this.terrain) {
			const item = this.terrain[locStr];
			item.draw(ctx);
		}
		// Draw powerups
		this.powerups.forEach(p => p.draw(ctx));
		// Draw actors
		this.actors.forEach(a => a.draw(ctx));
	}

	getColliders(actor, existing) {
		if (actor.dead) {
			return [];
		}
		const colliders = [];
		if (existing) {
			existing.forEach(item => {
				if (overlaps(actor, item)) {
					colliders.push(item);
				}
			});
			return colliders;
		}
		for (const locStr in this.terrain) {
			if (overlaps(actor, this.terrain[locStr])) {
				colliders.push(this.terrain[locStr]);
			}
		}
		for (let i=0; i<this.actors.length; i++) {
			if (actor == this.actors[i]) {
				continue;
			}
			if (overlaps(actor, this.actors[i])) {
				colliders.push(this.actors[i]);
			}
		}
		return colliders;
	}

	// p in screen coords
	getGridPoint(p) {
		const x = this.topLeft.x + p.x;
		const y = this.topLeft.y + p.y;
		return new Point(x,y);
	}

	// p in grid coords
	getLoc(p) {
		p = this.getSnapToGrid(p);
		return new Point(p.x / this.blockSize, p.y / this.blockSize);
	}

	// p in grid coords
	getSnapToGrid(p) {
		let modX = p.x % this.blockSize;
		let modY = p.y % this.blockSize;
		if (modX < 0) modX += this.blockSize;
		if (modY < 0) modY += this.blockSize;
		return new Point(p.x - modX, p.y - modY);
	}

	keydown(e) {
		const mult = e.shiftKey ? 8 : 1;
		switch (e.key) {
			case 'ArrowLeft': this.topLeft.x -= mult*this.moveSize; return true;
			case 'ArrowRight': this.topLeft.x += mult*this.moveSize; return true;
			case 'ArrowUp': this.topLeft.y -= mult*this.moveSize; return true;
			case 'ArrowDown': this.topLeft.y += mult*this.moveSize; return true;
		} 
		if (this.player && this.player.keydown(e)) {
			return true;
		}
		return false;
	}

	keyup(e) {
		if (this.player) {
			this.player.keyup(e);
		}
	}

	// json is an object, not a string
	loadJson(json, restart) {
		const oldPlayer = this.player;
		this.name = json.name;
		this.next = json.next;
		this.terrain = {};
		this.actors = [];
		this.powerups = [];
		this.player = null;
		json.terrain.forEach(t => {
			loadActorObj(t, this, this.images);
		});
		json.actors.forEach(a => {
			loadActorObj(a, this, this.images);
		});
		json.powerups.forEach(p => {
			loadActorObj(p, this, this.images);
		});
		if (restart && this.player) {
			this.player.coins = this.savCoins;
			this.player.life = this.savLife;
			this.player.bomb = this.savBomb;
		} else if (oldPlayer && this.player) {
			this.player.coins = oldPlayer.coins;
			this.player.life = oldPlayer.life;
			this.player.bomb = oldPlayer.bomb;
		}
		if (this.player) {
			this.savCoins = this.player.coins;
			this.savLife = this.player.life;
			this.savBomb = this.player.bomb;
		}
	}

	loadLevel(name, restart) {
		fetch('load.php?name=' + encodeURIComponent(name))
		.then(resp => resp.json())
		.then(json => {
			if (json['err']) {
				alert(json['err']);
				return;
			}
			this.loadJson(json, restart);
		})
		.catch(err => alert('Failed to fetch level ' + name + ' ' + err));
	}

	// Not used
	get screenRect() {
		return new Rect(this.topLeft.clone(), this.canvas.width, this.canvas.height);
	}

	// Item is close to being on screen
	get screenRectWithBuffer() {
		const xc = this.topLeft.x + this.canvas.width/2;
		const yc = this.topLeft.y + this.canvas.height/2;
		const w = this.canvas.width + FAR_AWAY;
		const h = this.canvas.height + FAR_AWAY;
		const topLeft = new Point(xc - w/2, yc - h/2);
		return new Rect(topLeft, w, h);
	}

	tick() {
		const rect = this.screenRectWithBuffer;
		this.actors.forEach(a => {
			if (this.contains(a, rect)) {
				a.tick();
			}
		});
		this.powerups.forEach(p => {
			if (this.contains(p, rect)) {
				p.tick();
			}
		});
		this.clouds.forEach(b => b.tick());
		this.bg.tick();
		for (const locStr in this.terrain) {
			const t = this.terrain[locStr];
			if (t.tick && this.contains(t, rect)) {
				t.tick();
			}
		}
		// Remove clouds
		const keepClouds = [];
		for (let i=0; i<this.clouds.length; i++) {
			if (!this.clouds[i].toRemove) {
				keepClouds.push(this.clouds[i]);
			}
		}
		this.clouds = keepClouds;
		// Spawn new clouds
		// Don't use while loop because it can hang game
		if (this.clouds.length < N_CLOUDS) {
			this.addCloud(true);
		}
		// Follow player unless editing or dead
		if (!this.editing && this.player && !this.player.dead) {
			const cx = this.player.rect.topLeft.x + this.player.rect.width/2;
			const cy = this.player.rect.topLeft.y + this.player.rect.height/2;
			this.topLeft.x = cx - this.canvas.width/2;
			this.topLeft.y = cy - this.canvas.height/2;
		}
	}

	toJsonObj() {
		const obj = {name: this.name, next: this.next, terrain: [], actors: [], powerups: []};
		for (const locStr in this.terrain) {
			const tj = actorToObj(this.terrain[locStr]);
			obj.terrain.push(tj);
		}
		this.actors.forEach(a => {
			const aj = actorToObj(a);
			obj.actors.push(aj);
		});
		this.powerups.forEach(p => {
			const pj = actorToObj(p);
			obj.powerups.push(pj);
		});
		return obj;
	}
}

class PaletteElement {
	constructor(params) {
		this.palette = params.palette;
		this.name = params.name;
		this.img = params.img;
		this.clickFn = params.clickFn;
		this.topLeft = params.topLeft;
		this.hovering = false;
	}

	click(p) {
		if (this.paddedRect.contains(p)) {
			this.clickFn();
			return true;
		}
		return false;
	}

	get mult() {
		const wMult = this.img.width / PALETTE_IMG_SIZE;
		const hMult = this.img.height / PALETTE_IMG_SIZE;
		if (wMult >= hMult && wMult > 1) {
			return wMult;
		}
		if (hMult >= wMult && hMult > 1) {
			return hMult;
		}
		return 1;
	}

	get width() {
		return this.img.width / this.mult;
	}

	get height() {
		return this.img.height / this.mult;
	}

	draw(ctx) {
		const r = this.rect;
		const rp = this.paddedRect;
		ctx.globalAlpha = 0.2;
		if (this.palette.placing == this.name || this.hovering) {
			ctx.fillStyle = '#f00';
			ctx.fillRect(rp.topLeft.x, rp.topLeft.y, rp.width, rp.height);
			ctx.globalAlpha = 1;
			ctx.strokeStyle = '#f00';
			ctx.lineWidth = 2;
			ctx.strokeRect(rp.topLeft.x, rp.topLeft.y, rp.width, rp.height);
		} else {
			ctx.fillStyle = '#333';
			ctx.fillRect(rp.topLeft.x, rp.topLeft.y, rp.width, rp.height);
			ctx.globalAlpha = 1;
			ctx.strokeStyle = '#333';
			ctx.lineWidth = 2;
			ctx.strokeRect(rp.topLeft.x, rp.topLeft.y, rp.width, rp.height);
		}
		ctx.drawImage(this.img, r.topLeft.x, r.topLeft.y, r.width, r.height);
	}

	get rect() {
		const w = this.width;
		const h = this.height;
		const x = this.topLeft.x + PALETTE_WIDTH/2 - w/2;
		const y = this.topLeft.y;
		return new Rect(new Point(x, y), w, h);
	}

	get paddedRect() {
		const r = this.rect;
		const x = r.topLeft.x + r.width/2 - PALETTE_WIDTH/2;
		const y = r.topLeft.y - PALETTE_Y_PAD;
		return new Rect(new Point(x, y), PALETTE_WIDTH, r.height + 2*PALETTE_Y_PAD);
	}

	mousemove(p) {
		this.hovering = this.paddedRect.contains(p);
	}

	mouseout() {
		this.hovering = false;
	}
}

class Palette {
	constructor(params) {
		this.images = params.images;
		this.canvas = params.canvas;
		this.elts = [];
		this.packedElts = [];
		this.firstIdx = 0;
		this.lastIdx = 0; // Updated in pack and used to determine if we can scroll more
		this.placing = '';
		this.scrollUpElt = new PaletteElement({
			palette: this,
			name: 'scroll-up',
			img: this.images['scroll-up'],
			clickFn: () => {
				this.scrollUp();
			},
			topLeft: new Point(
				PALETTE_CENTER_X - PALETTE_WIDTH/2,
				PALETTE_TOP_Y),
		});
		// Top y gets recalculated in pack method
		this.scrollDownElt = new PaletteElement({
			palette: this,
			name: 'scroll-down',
			img: this.images['scroll-down'],
			clickFn: () => {
				this.scrollDown();
			},
			topLeft: new Point(
				PALETTE_CENTER_X - PALETTE_WIDTH/2,
				PALETTE_TOP_Y),
		});
	}

	add(name, img) {
		this.elts.push(new PaletteElement({
			palette: this,
			name,
			img,
			clickFn: () => {
				this.placing = name;
			},
			// topLeft.y recalculated in pack method
			topLeft: new Point(
				PALETTE_CENTER_X - PALETTE_WIDTH/2, 
				PALETTE_TOP_Y),
		}));
		this.pack();
	}

	// Return true if we've hit a palette element
	click(p) {
		for (let i=0; i<this.packedElts.length; i++) {
			const elt = this.packedElts[i];
			if (elt.click(p)) {
				return true;
			}
		}
		return false;
	}

	draw(ctx) {
		this.packedElts.forEach(e => e.draw(ctx));
	}

	mousemove(p) {
		this.packedElts.forEach(e => {
			e.mousemove(p);
		});
	}

	mouseout() {
		this.packedElts.forEach(e => {
			e.mouseout();
		});
	}

	pack() {
		let hUsed = 0;
		hUsed += this.scrollUpElt.paddedRect.height;
		hUsed += this.scrollDownElt.paddedRect.height;
		for (let i=this.firstIdx; i<this.elts.length; i++) {
			const hNew = hUsed + this.elts[i].paddedRect.height;
			if (hNew > this.canvas.height - 2*PALETTE_TOP_Y) {
				break;
			}
			this.lastIdx = i;
			hUsed = hNew;
		}
		const pad = 
			(this.canvas.height - 2*PALETTE_TOP_Y - hUsed) 
			/ (this.lastIdx - this.firstIdx + 2);
		this.packedElts = [this.scrollUpElt];
		let y = PALETTE_TOP_Y + this.scrollUpElt.paddedRect.height;
		for (let i=this.firstIdx; i<=this.lastIdx; i++) {
			const elt = this.elts[i];
			elt.topLeft.y = y + pad;
			this.packedElts.push(elt);
			y += pad + elt.paddedRect.height;
		}
		this.scrollDownElt.topLeft.y = pad + y;
		this.packedElts.push(this.scrollDownElt);
	}

	scrollDown() {
		if (this.lastIdx < this.elts.length-1) {
			this.firstIdx++;
		}
		this.pack();
	}

	scrollUp() {
		if (this.firstIdx > 0) {
			this.firstIdx--;
		}
		this.pack();
	}
}

class HUD {
	constructor(grid, images) {
		this.grid = grid;
		this.images = images;
	}

	draw(ctx) {
		// Player life
		const heart = this.images['heart'];
		const empty = this.images['heart-empty']
		if (this.grid.player && heart && empty) {
			for (let i=0; i<MAX_LIFE; i++) {
				const img = i < this.grid.player.life ? heart : empty;
				const x = this.grid.canvas.width - (HEART_PAD + HEART_SIZE) * (i + 1);
				const y = 20;
				const ow = img.width;
				const oh = img.height;
				const h = HEART_SIZE/ow * oh;
				ctx.drawImage(img, x, y, HEART_SIZE, h);
			}
		}
		// Player coins
		const coin = this.images['coin'];
		if (this.grid.player && coin) {
			const cx = this.grid.canvas.width/2;
			const y = 15;
			const ow = coin.width;
			const oh = coin.height;
			const h = COIN_SIZE/ow * oh;
			ctx.drawImage(coin, cx-COIN_SIZE-5, y, COIN_SIZE, h);
			ctx.save();
			ctx.font = 'bold ' + COIN_SIZE + 'px sans';
			ctx.fillStyle = '#fd6';
			ctx.strokeStyle = '#000';
			ctx.lineWidth = 2;
			ctx.fillText(this.grid.player.coins, cx+5, y+COIN_SIZE-6);
			ctx.strokeText(this.grid.player.coins, cx+5, y+COIN_SIZE-6);
			ctx.restore();
		}
	}
}

class TextField {
	constructor(rect, size, color) {
		this.rect = rect;
		this.size = size;
		this.color = color;
		this.active = false;
		this.hover = false;
		this.text = '';
	}

	click(p) {
		if (this.rect.contains(p)) {
			this.active = true;
			return true;
		} else {
			this.active = false;
			return false;
		}
	}

	keydown(e) {
		if (!this.active) {
			return false;
		}
		// Don't consume modifier key combos
		if (e.altKey || e.ctrlKey || e.metaKey) {
			return false;
		}
		if ('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890'.includes(e.key)) {
			this.text += e.key;
			// Keep it within the box
			const ctx = document.createElement('canvas').getContext('2d');
			ctx.font = 'bold ' + this.size + 'px sans';
			const tm = ctx.measureText(this.text);
			if (tm.width > this.rect.width - 2*BUTTON_PAD) {
				this.text = this.text.substr(0, this.text.length-1);
			}
			return true;
		}
		if (e.key == 'Backspace') {
			this.text = this.text.substr(0, this.text.length-1);
			return true;
		}
		return false;
	}

	draw(ctx) {
		ctx.fillStyle = this.active || this.hover ? '#fa2' : '#fd2';
		ctx.fillRect(this.rect.topLeft.x, this.rect.topLeft.y, this.rect.width, this.rect.height);
		ctx.font = 'bold ' + this.size + 'px sans';
		ctx.fillStyle = this.color;
		const x = this.rect.topLeft.x + BUTTON_PAD;
		const y = this.rect.topLeft.y + BUTTON_PAD + this.size * 0.75;
		ctx.fillText(this.text, x, y);
		ctx.strokeStyle = BUTTON_BORDER;
		ctx.lineWidth = 1;
		ctx.strokeText(this.text, x, y);
		ctx.strokeStyle = this.active || this.hover ? '#f00' : BUTTON_BORDER;
		ctx.lineWidth = 2;
		ctx.strokeRect(this.rect.topLeft.x, this.rect.topLeft.y, this.rect.width, this.rect.height);
	}
	
	mousemove(p) {
		this.hover = this.rect.contains(p);
	}

	mouseout() {
		this.hover = false;
	}
}

class LevelSpinner {
	constructor(rect, size, color, n, images) {
		this.main = new TextField(rect, size, color);
		this.list = [];
		for (let i=0; i<n; i++) {
			const field = new TextField(new Rect(
				new Point(rect.topLeft.x, rect.topLeft.y + 40 + (i+1)*(rect.height + 5)),
				rect.width, rect.height),
				size, color);
			this.list.push(field);
		}
		this.up = images['scroll-up'];
		this.down = images['scroll-down'];
		this.upTopLeft = new Point(this.list[0].rect.topLeft.x + this.list[0].rect.width/2 
			- this.up.width/2,
			this.list[0].rect.topLeft.y - this.up.height - 5);
		this.downTopLeft = new Point(this.list.at(-1).rect.topLeft.x + this.list.at(-1).rect.width/2
			- this.down.width/2,
			this.list.at(-1).rect.topLeft.y + this.list.at(-1).rect.height + 5);
		this.upRect = new Rect(this.upTopLeft.clone(), this.up.width, this.up.height);
		this.downRect = new Rect(this.downTopLeft.clone(), this.down.width, this.down.height);
		
		this.del = images['delete'];
		this.delTopLeft = new Point(this.upTopLeft.x + this.upRect.width + 10, 
			this.upTopLeft.y);
		this.delRect = new Rect(this.delTopLeft.clone(), this.upRect.height, this.upRect.height);

		this.startIdx = 0;
		this.loadLevels();
	}

	click(p) {
		// Yes, its weird these names are backwards but that's the correct behavior
		if (this.upRect.contains(p)) {
			this.scrollDown();
			return true;
		}
		if (this.downRect.contains(p)) {
			this.scrollUp();
			return true;
		}
		if (this.delRect.contains(p)) {
			this.main.text = '';
			return true;
		}
		for (let i=0; i<this.list.length; i++) {
			if (this.list[i].rect.contains(p)) {
				if (this.list[i].text) {
					this.main.text = this.list[i].text;
				}
				return true;
			}
		}
		return false;
	}

	draw(ctx) {
		this.main.draw(ctx);
		for (let i=0; i<this.list.length; i++) {
			this.list[i].draw(ctx);
		}
		ctx.strokeStyle = BUTTON_BORDER;
		ctx.lineWidth = BUTTON_BORDER_WIDTH;
		ctx.drawImage(this.up, this.upTopLeft.x, this.upTopLeft.y);
		ctx.drawImage(this.down, this.downTopLeft.x, this.downTopLeft.y);
		ctx.drawImage(this.del, this.delTopLeft.x, this.delTopLeft.y, this.delRect.width, 
			this.delRect.height);
	}

	loadLevels() {
		this.levels = [];
		this.startIdx = 0;
		fetch('levels.php')
		.then(resp => resp.json())
		.then(json => {
			if (json['err']) {
				alert(json['err']);
				return;
			}
			this.levels = json;
			this.levels.sort();
			this.populateList();
			if (this.levels.length > 0) {
				this.main.text = this.levels[0];
			} else {
				this.main.text = '';
			}
		})
		.catch(err => alert('Fetch to levels.php failed'));

	}

	mousemove(p) {
		this.list.forEach(tf => {
			if (tf.text) {
				tf.mousemove(p);
			}
		});
	}

	mouseout() {
		this.list.forEach(tf => {
			tf.mouseout();
		});
	}

	populateList() {
		for (let i=0; i<this.list.length; i++) {
			if (this.startIdx + i < this.levels.length) {
				this.list[i].text = this.levels[this.startIdx + i];
			} else {
				this.list[i].text = '';
			}
		}
	}
	
	scrollDown() {
		if (this.startIdx == 0) {
			return;
		}
		this.startIdx--;
		this.populateList();
	}

	scrollUp() {
		if (this.startIdx + this.list.length >= this.levels.length) {
			return;
		}
		this.startIdx++;
		this.populateList();
	}
}

class SaveLevelOverlay {
	constructor(editor) {
		this.editor = editor;
		this.grid = editor.grid;
		this.visible = false;
		this.nameLabel = new Label(new Point(0,60),
			'Level Name',
			TEXT_SIZE,
			TEXT_FG);
		const cx = this.grid.canvas.width/2;
		this.nameLabel.rect.topLeft.x = cx - this.nameLabel.rect.width - 10;
		this.passLabel = new Label(new Point(0, this.nameLabel.rect.topLeft.y 
			+ this.nameLabel.rect.height + 35),
			'Password',
			TEXT_SIZE,
			TEXT_FG);
		this.passLabel.rect.topLeft.x = cx - this.passLabel.rect.width - 10;
		this.nextLabel = new Label(new Point(0, this.passLabel.rect.topLeft.y
			+ this.passLabel.rect.height + 35),
			'Next Level',
			TEXT_SIZE,
			TEXT_FG);
		this.nextLabel.rect.topLeft.x = cx - this.nextLabel.rect.width - 10;
		this.saveButton = new Button(
			new Point(0, this.nextLabel.rect.topLeft.y + this.nextLabel.rect.height + 35),
			'Save',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				if (this.nameField.text == '') {
					alert('Level name must not be empty');
					return;
				}
				if (this.passField.text == '') {
					alert('Password must not be empty');
					return;
				}
				this.grid.name = this.nameField.text;
				this.grid.next = this.levelSpinner.main.text;
				const json = this.grid.toJsonObj();
				const obj = {level: json, password: this.passField.text};
				fetch('save.php', {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						'Accept': 'application/json',
					},
					body: JSON.stringify(obj),
				})
				.then(resp => resp.json())
				.then(json => {
					if (json == 'success') {
						alert('success');
						// Kind of bad but whatever
						this.levelSpinner.loadLevels();
						this.editor.loadOverlay.levelSpinner.loadLevels();
					} else {
						alert(json['err']);
					}
				})
				.catch(err => alert('Fetch to save.php failed'));
			});
		this.saveButton.rect.topLeft.x = cx - this.saveButton.rect.width - 10;
		this.saveButton.label.rect.topLeft.x = this.saveButton.rect.topLeft.x + BUTTON_PAD;
		this.cancelButton = new Button(
			new Point(0, this.saveButton.rect.topLeft.y + this.saveButton.rect.height + 15),
			'Cancel',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				this.visible = false;
			});
		this.cancelButton.rect.topLeft.x = cx - this.cancelButton.rect.width - 10;
		this.cancelButton.label.rect.topLeft.x = this.cancelButton.rect.topLeft.x + BUTTON_PAD;
		this.delButton = new Button(
			new Point(0, this.cancelButton.rect.topLeft.y + this.cancelButton.rect.height + 15),
			'Delete',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				const name = encodeURIComponent(this.nameField.text);
				const pass = encodeURIComponent(this.passField.text);
				fetch(`delete.php?name=${name}&password=${pass}`)
				.then(resp => resp.json())
				.then(json => {
					if (json['err']) {
						alert(json['err']);
						return;
					}
					this.levelSpinner.loadLevels();
					this.editor.loadOverlay.levelSpinner.loadLevels();
				})
				.catch(err => alert('Failed delete: ' + err));
			});
		this.delButton.rect.topLeft.x = cx - this.delButton.rect.width-10;
		this.delButton.label.rect.topLeft.x = this.delButton.rect.topLeft.x + BUTTON_PAD;
		
		this.nameField = new TextField(new Rect(new Point(
			cx + 10, this.nameLabel.rect.topLeft.y-13),
			300, 55), TEXT_SIZE, '#f55');
		this.passField = new TextField(new Rect(new Point(
			cx + 10, this.passLabel.rect.topLeft.y-13),
			300, 55), TEXT_SIZE, '#f55');

		// Wait until images load to add spinner as it depends on scroll-up and scroll-down
		const task = setInterval(() => {
			if (!this.editor.palette) {
				return;
			}
			this.levelSpinner = new LevelSpinner(new Rect(new Point(
				cx + 10, this.nextLabel.rect.topLeft.y-13),
				300, 55), TEXT_SIZE, '#f55',
				4, this.editor.palette.images);
			clearInterval(task);
		}, 500);
	}

	click(p) {
		if (!this.visible) {
			return false;
		}
		const c0 = this.nameField.click(p);
		const c1 = this.passField.click(p);
		const c2 = this.levelSpinner ? this.levelSpinner.click(p) : false;
		const c3 = this.cancelButton.click(p);
		const c4 = this.saveButton.click(p);
		const c5 = this.delButton.click(p);
		return c0 || c1 || c2 || c3 || c4 || c5;
	}

	draw(ctx) {
		if (!this.visible) {
			return;
		}
		this.nameLabel.draw(ctx);
		this.passLabel.draw(ctx);
		this.nextLabel.draw(ctx);
		this.saveButton.draw(ctx);
		this.cancelButton.draw(ctx);
		this.delButton.draw(ctx);
		this.nameField.draw(ctx);
		this.passField.draw(ctx);
		if (this.levelSpinner) {
			this.levelSpinner.draw(ctx);
		}
	}

	keydown(e) {
		if (!this.visible) {
			return false;
		}
		const k0 = this.nameField.keydown(e);
		const k1 = this.passField.keydown(e);
		return k0 || k1;
	}

	mousemove(p) {
		this.saveButton.mousemove(p);
		this.cancelButton.mousemove(p);
		this.delButton.mousemove(p);
		this.nameField.mousemove(p);
		this.passField.mousemove(p);
		if (this.levelSpinner) {
			this.levelSpinner.mousemove(p);
		}
	}

	mouseout() {
		this.saveButton.mouseout();
		this.cancelButton.mouseout();
		this.delButton.mouseout();
		this.nameField.mouseout();
		this.passField.mouseout();
		if (this.levelSpinner) {
			this.levelSpinner.mouseout();
		}
	}
}

class LoadLevelOverlay {
	constructor(editor) {
		this.editor = editor;
		this.grid = editor.grid;
		this.visible = false;
		const cx = editor.grid.canvas.width/2;
		this.levelLabel = new Label(new Point(0,70),
			'Level to Load',
			TEXT_SIZE,
			TEXT_FG);
		this.levelLabel.rect.topLeft.x = cx - this.levelLabel.rect.width - 10;
		this.loadButton = new Button(
			new Point(0, this.levelLabel.rect.topLeft.y + this.levelLabel.rect.height + 35),
			'Load',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				if (this.levelSpinner.main.text) {
					this.grid.loadLevel(this.levelSpinner.main.text);
				}
			});
		this.loadButton.rect.topLeft.x = cx - this.loadButton.rect.width - 10;
		this.loadButton.label.rect.topLeft.x = this.loadButton.rect.topLeft.x + BUTTON_PAD;
		this.cancelButton = new Button(
			new Point(0, this.loadButton.rect.topLeft.y + this.loadButton.rect.height + 15),
			'Cancel',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				this.visible = false;
			});
		this.cancelButton.rect.topLeft.x = cx - this.cancelButton.rect.width - 10;
		this.cancelButton.label.rect.topLeft.x = this.cancelButton.rect.topLeft.x + BUTTON_PAD;

		// Wait until images load to add spinner as it depends on scroll-up and scroll-down
		const task = setInterval(() => {
			if (!this.editor.palette) {
				return;
			}
			this.levelSpinner = new LevelSpinner(new Rect(new Point(
				cx + 10, 60),
				300, 55), TEXT_SIZE, '#f55',
				6, this.editor.palette.images);
			clearInterval(task);
		}, 500);
	}
	
	click(p) {
		if (!this.visible) {
			return false;
		}
		const c0 = this.levelSpinner ? this.levelSpinner.click(p) : false;
		const c1 = this.loadButton.click(p);
		const c2 = this.cancelButton.click(p);
		return c0 || c1 || c2;
	}

	draw(ctx) {
		if (!this.visible) {
			return;
		}
		this.levelLabel.draw(ctx);
		this.loadButton.draw(ctx);
		this.cancelButton.draw(ctx);
		if (this.levelSpinner) {
			this.levelSpinner.draw(ctx);
		}
	}

	mousemove(p) {
		this.loadButton.mousemove(p);
		this.cancelButton.mousemove(p);
		if (this.levelSpinner) {
			this.levelSpinner.mousemove(p);
		}
	}

	mouseout() {
		this.loadButton.mouseout();
		this.cancelButton.mouseout();
		if (this.levelSpinner) {
			this.levelSpinner.mouseout();
		}
	}
}

class GameOverlay {
	constructor(editor) {
		this.editor = editor;
		this.grid = editor.grid;
		this.musicOff = new Button(new Point(20, 20),
			'Music Off',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				this.grid.musicPlaying = false;
				this.grid.sounds.stopMusic(this.grid.themes[this.grid.curThemeIdx]);
			});
		this.musicOn = new Button(new Point(20, 40+this.musicOff.rect.height),
			'Music On',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				this.grid.musicPlaying = true;
				this.grid.sounds.playMusic(this.grid.themes[this.grid.curThemeIdx]);
			});
		this.switchMusic = new Button(new Point(40+this.musicOff.rect.width, 20),
			'Switch Music',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				this.grid.musicPlaying = true;
				this.grid.curThemeIdx = (this.grid.curThemeIdx+1)%this.grid.themes.length;
				this.grid.sounds.playMusic(this.grid.themes[this.grid.curThemeIdx]);
			});
		this.started = false;
		this.startButton = new Button(new Point(0, this.grid.canvas.height/2-20),
			'Start Game',
			64,
			BUTTON_BG,
			() => {
				this.grid.musicPlaying = true;
				this.started = true;
				this.grid.sounds.playMusic(this.grid.themes[this.grid.curThemeIdx]);
				this.grid.loadLevel('Gopher1');
			});
		this.startButton.rect.topLeft.x = this.grid.canvas.width/2
			- this.startButton.rect.width/2;
		this.startButton.label.rect.topLeft.x = this.startButton.rect.topLeft.x + BUTTON_PAD;
		this.restartButton = new Button(new Point(20, this.musicOn.rect.topLeft.y 
			+ this.musicOn.rect.height + 20),
			'Restart Level',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				if (this.grid.name) {
					this.grid.loadLevel(this.grid.name, true);
				} else {
					this.grid.loadLevel('Gopher1');
				}
			});
		this.controlsButton = new Button(new Point(20, this.restartButton.rect.topLeft.y
			+ this.restartButton.rect.height + 20),
			'Controls',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				this.controlsVisible = !this.controlsVisible;
			});
		const cx = this.grid.canvas.width/2;
		this.controlsLabel1 = new Label(new Point(0,160),
			'WASD To Move',
			TEXT_SIZE,
			TEXT_FG);
		this.controlsLabel1.rect.topLeft.x = cx - this.controlsLabel1.rect.width/2 - 10;
		this.controlsLabel2 = new Label(new Point(0,240),
			'Hold Space While Moving',
			TEXT_SIZE,
			TEXT_FG);
		this.controlsLabel2.rect.topLeft.x = cx - this.controlsLabel2.rect.width/2 - 10;
		this.controlsLabel3 = new Label(new Point(0,290),
			'To Pull Crate',
			TEXT_SIZE,
			TEXT_FG);
		this.controlsLabel3.rect.topLeft.x = cx - this.controlsLabel3.rect.width/2 - 10;
		this.controlsLabel4 = new Label(new Point(0,370),
			'Press E To Throw Bomb',
			TEXT_SIZE,
			TEXT_FG);
		this.controlsLabel4.rect.topLeft.x = cx - this.controlsLabel4.rect.width/2 - 10;
	}

	click(p) {
		const c0 = this.started ? this.musicOff.click(p) : false;
		const c1 = this.started ? this.switchMusic.click(p) : false;
		const c2 = this.started ? false : this.startButton.click(p);
		const c3 = this.started ? this.musicOn.click(p) : false;
		const c4 = this.started ? this.restartButton.click(p) : false;
		const c5 = this.started ? this.controlsButton.click(p) : false;
		return c0 || c1 || c2 || c3 || c4 || c5;
	}

	draw(ctx) {
		if (this.started || this.grid.editing) {
			this.musicOff.draw(ctx);
			this.musicOn.draw(ctx);
			this.switchMusic.draw(ctx);
			this.restartButton.draw(ctx);
			this.controlsButton.draw(ctx);
			if (this.controlsVisible) {
				this.controlsLabel1.draw(ctx);
				this.controlsLabel2.draw(ctx);
				this.controlsLabel3.draw(ctx);
				this.controlsLabel4.draw(ctx);
			}
		} else {
			this.startButton.draw(ctx);
		}
	}

	mousemove(p) {
		this.musicOn.mousemove(p);
		this.musicOff.mousemove(p);
		this.switchMusic.mousemove(p);
		this.startButton.mousemove(p);
		this.restartButton.mousemove(p);
		this.controlsButton.mousemove(p);
	}

	mouseout() {
		this.musicOn.mouseout();
		this.musicOff.mouseout();
		this.switchMusic.mouseout();
		this.startButton.mouseout();
		this.restartButton.mouseout();
		this.controlsButton.mouseout();
	}
}

class EditorOverlay {
	constructor(grid, images) {
		this.grid = grid;
		this.minimap = new Minimap(grid);
		const bh = grid.canvas.height - BUTTON_SIZE - 2*BUTTON_PAD - 10;
		this.load = new Button(new Point(20, bh),
			'Load Level',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				this.saveOverlay.visible = false;
				this.loadOverlay.visible = true;
			});
		this.save = new Button(new Point(40 + this.load.rect.width, bh), 
			'Save Level', 
			BUTTON_SIZE, 
			BUTTON_BG, 
			() => {
				this.saveOverlay.visible = true;
				this.loadOverlay.visible = false;
			});
		this.newButton = new Button(new Point(60 
			+ this.load.rect.width + this.save.rect.width, bh),
			'New Level',
			BUTTON_SIZE,
			BUTTON_BG,
			() => {
				const json = {terrain: [], actors: [], powerups: []};
				this.grid.loadJson(json, true);
			});
		// Initialize palette only after we've loaded images
		this.palette = null;
		this.saveOverlay = new SaveLevelOverlay(this);
		this.loadOverlay = new LoadLevelOverlay(this);
		this.gameOverlay = new GameOverlay(this);
	}

	click(p) {
		const c0 = this.grid.editing ? this.save.click(p) : false;
		const c1 = this.load.click(p);
		const c2 = (this.palette && this.grid.editing) ? this.palette.click(p) : false;
		const c3 = this.saveOverlay.click(p);
		const c4 = this.loadOverlay.click(p);
		const c5 = this.grid.editing ? false : this.gameOverlay.click(p);
		const c6 = this.grid.editing ? this.newButton.click(p) : false;
		return c0 || c1 || c2 || c3 || c4 || c5 || c6;
	}

	draw(ctx) {
		if (this.grid.editing) {
			this.minimap.draw(ctx);
			this.save.draw(ctx);
			this.newButton.draw(ctx);
		} else {
			this.gameOverlay.draw(ctx);
		}
		this.load.draw(ctx);
		if (this.palette && this.grid.editing) {
			this.palette.draw(ctx);
		}
		this.saveOverlay.draw(ctx);
		this.loadOverlay.draw(ctx);
	}

	keydown(e) {
		const k0 = this.saveOverlay.keydown(e);
		return k0;
	}

	mousemove(p) {
		this.save.mousemove(p);
		this.load.mousemove(p);
		this.newButton.mousemove(p);
		if (this.palette) {
			this.palette.mousemove(p);
		}
		this.saveOverlay.mousemove(p);
		this.loadOverlay.mousemove(p);
		this.gameOverlay.mousemove(p);
	}

	mouseout() {
		this.save.mouseout();
		this.load.mouseout();
		this.newButton.mouseout();
		if (this.palette) {
			this.palette.mouseout();
		}
		this.saveOverlay.mouseout();
		this.loadOverlay.mouseout();
		this.gameOverlay.mouseout();
	}
}

window.addEventListener('load', e => {
	const params = new URLSearchParams(window.location.search);
	const canvas = $('#editor-canvas');
	const images = {};
	const grid = new Grid(canvas, images, params.has("editing"));
	const hud = new HUD(grid, images);
	const overlay = new EditorOverlay(grid);

	let nLoaded = 0;
	// Load images
	let imgRes = [
		"delete.png",
		"bricks-1.png", "bricks-2.png", 
		"crate-1.png", "crate-2.png", "crate-3.png",
		"stone-floor.png", "stone-floor-island.png", "stone-floor-left.png", 
		"stone-floor-middle.png", "stone-floor-right.png", 
		"gopher-left.png", "gopher-right.png",
		"mushroom-man-left.png", "mushroom-man-right.png",
		"mushroom-man-boop-left.png", "mushroom-man-boop-right.png",
		"lava-1.png", "lava-2.png", "lava-3.png",
		"scroll-up.png", "scroll-down.png",
		"ziggy-left.png", "ziggy-right.png",
		"heart.png", "heart-empty.png",
		"coin.png",
		"plant.png",
		"bomb.png", "bomb-lit.png",
		"explosion.png",
		"ferris.png",
		"qbox-orange.png", "qbox-green.png", "qbox-red.png", "qbox-blue.png", "qbox-used.png",
		"pipe.png",
	];

	imgRes.forEach(imgFname => {
		const name = imgFname.split(".")[0];
		const img = new Image();
		img.src = 'inkscape/' + imgFname;
		images[name] = img;
		img.addEventListener('load', () => {
			nLoaded++;
			if (nLoaded == imgRes.length) {
				const palette = new Palette({images, canvas});
				palette.add('delete', images['delete']);
				palette.add('stone-floor', images['stone-floor']);
				palette.add('bricks', images['bricks-1']);
				palette.add('lava', images['lava-1']);
				palette.add('qbox-orange', images['qbox-orange']);
				palette.add('qbox-green', images['qbox-green']);
				palette.add('qbox-red', images['qbox-red']);
				palette.add('qbox-blue', images['qbox-blue']);
				palette.add('pipe', images['pipe']);
				palette.add('crate', images['crate-1']);
				palette.add('gopher', images['gopher-right']);
				palette.add('mushroom-man', images['mushroom-man-left']);
				palette.add('ziggy', images['ziggy-left']);
				palette.add('ferris', images['ferris']);
				palette.add('plant', images['plant']);
				palette.add('heart', images['heart']);
				palette.add('coin', images['coin']);
				palette.add('bomb', images['bomb']);
				// Initialize in overlay
				overlay.palette = palette;
			}
		});
	});

	document.addEventListener('keydown', e => {
		// Prevent default only if we consume the keypress
		const gc = grid.keydown(e);
		const ed = overlay.keydown(e);
		if (gc || ed) {
			e.preventDefault();
		}
	});

	document.addEventListener('keyup', e => {
		grid.keyup(e);
	});

	function tryDelete(p) {
		const palette = overlay.palette;
		if (palette.placing == 'delete') {
			const gp = grid.getGridPoint(p);
			const sp = grid.getSnapToGrid(gp);
			const itemLocStr = locStr(grid.getLoc(sp));
			delete grid.terrain[itemLocStr];
			/*for (const locStr in grid.terrain) {
				if (itemLocStr == locStr) {
					delete grid.terrain[locStr];
				}
			}*/
			for (let i=0; i<grid.actors.length; i++) {
				if (grid.actors[i].rect.contains(gp)) {
					grid.actors.splice(i, 1);
					break;
				}
			}
			for (let i=0; i<grid.powerups.length; i++) {
				if (grid.powerups[i].rect.contains(gp)) {
					grid.powerups.splice(i, 1);
					break;
				}
			}
		}
	}

	function tryPlaceTerrain(p) {
		const palette = overlay.palette;
		const sp = grid.getSnapToGrid(grid.getGridPoint(p));
		if (palette.placing == 'stone-floor') {
			const item = new StoneFloor(
				new Rect(sp, 64, 64),
				grid,
				images);
			grid.addTerrain(item);
		} else if (palette.placing == 'bricks') {
			const item = new Bricks(
				new Rect(sp, 64, 64),
				grid,
				images);
			grid.addTerrain(item);
		} else if (palette.placing == 'lava') {
			const item = new Lava(
				new Rect(sp, 64, 64),
				grid,
				images);
			grid.addTerrain(item);
		} else if (palette.placing == 'qbox-orange') {
			const item = new QuestionBox(
				new Rect(sp, 64, 64),
				grid,
				images, 
				'orange');
			grid.addTerrain(item);
		} else if (palette.placing == 'qbox-green') {
			const item = new QuestionBox(
				new Rect(sp, 64, 64),
				grid,
				images, 
				'green');
			grid.addTerrain(item);
		} else if (palette.placing == 'qbox-red') {
			const item = new QuestionBox(
				new Rect(sp, 64, 64),
				grid,
				images, 
				'red');
			grid.addTerrain(item);
		} else if (palette.placing == 'qbox-blue') {
			const item = new QuestionBox(
				new Rect(sp, 64, 64),
				grid,
				images, 
				'blue');
			grid.addTerrain(item);
		} else if (palette.placing == 'pipe') {
			const item = new Pipe(
				new Rect(sp, 64, 128),
				grid,
				images)
			grid.addTerrain(item);
		}
	}

	function tryPlaceActor(p) {
		const palette = overlay.palette;
		const gp = grid.getGridPoint(p);
		if (palette.placing == 'crate') {
			const crate = new Crate(
				new Rect(gp, 
					images['crate-1'].width, 
					images['crate-1'].height),
				grid,
				images);
			grid.addActor(crate);
		} else if (palette.placing == 'gopher') {
			const player = new Player(
				new Rect(gp, 
					images['gopher-right'].width, 
					images['gopher-right'].height),
				grid,
				images);
			grid.addActor(player);
		} else if (palette.placing == 'mushroom-man') {
			const mm = new MushroomMan(
				new Rect(gp,
					images['mushroom-man-left'].width,
					images['mushroom-man-left'].height),
				grid,
				images);
			grid.addActor(mm);
		} else if (palette.placing == 'ziggy') {
			const z = new Ziggy(
				new Rect(gp,
					images['ziggy-left'].width,
					images['ziggy-left'].height),
				grid,
				images);
			grid.addActor(z);
		} else if (palette.placing == 'heart') {
			const h = new Heart(
				new Rect(gp,
					images['heart'].width,
					images['heart'].height),
				grid,
				images);
			grid.addActor(h, true);
		} else if (palette.placing == 'coin') {
			const c = new Coin(
				new Rect(gp,
					images['coin'].width,
					images['coin'].height),
				grid,
				images);
			grid.addActor(c, true);
		} else if (palette.placing == 'plant') {
			const p = new Plant(
				new Rect(gp,
					images['plant'].width,
					images['plant'].height),
				grid,
				images);
			grid.addActor(p);
		} else if (palette.placing == 'bomb') {
			const b = new Bomb(
				new Rect(gp,
					images['bomb'].width,
					images['bomb'].height),
				grid,
				images);
			grid.addActor(b, true);
		} else if (palette.placing == 'ferris') {
			const f = new Ferris(
				new Rect(gp,
					images['ferris'].width,
					images['ferris'].height),
				grid,
				images);
			grid.addActor(f);
		}
	}

	canvas.addEventListener('mousemove', e => {
		const p = new Point(e.offsetX, e.offsetY);
		if (e.buttons === 1 && grid.editing) {
			tryDelete(p);
			tryPlaceTerrain(p);
			tryPlaceActor(p);
		} else {
			overlay.mousemove(p);
		}
	});

	canvas.addEventListener('mouseout', e => {
		overlay.mouseout();
	});

	canvas.addEventListener('click', e => {
		const p = new Point(e.offsetX, e.offsetY);
		if (overlay.click(p)) {
			return;
		}
		if (grid.editing) {
			tryDelete(p);
			tryPlaceTerrain(p);
			tryPlaceActor(p);
		}
	});

	function repaint() {
		const ctx = canvas.getContext('2d');
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		grid.draw();
		hud.draw(ctx);
		overlay.draw(ctx);
	}

	// Animation
	let lastts;

	// Animation for gamepad
	let prevLeft = false;
	let prevRight = false;
	let prevUp = false;
	let prevDown = false;
	let prevCratePull = false;
	let prevThrowBomb = false;

	// Gamepad debounce start and music buttons
	let pressedX = false;
	let pressedY = false;
	let pressedStart = false;

	function animate(t) {
		if (lastts === undefined) {
			lastts = t;
		}
		const elapsed = t - lastts;
		if (elapsed < FRAME_TIME) {
			requestAnimationFrame(animate);
			return;
		}
		lastts = t;
		
		// Gamepad
		const preset = $('#gamepad-select').selectedIndex;
		const gamepads = navigator.getGamepads();
		let gp = null;
		for (let i=0; i<gamepads.length; i++) {
			if (gamepads[i] != null) {
				gp = gamepads[i];
				break;
			}
		}
		if (gp) {
			// Start
			// Duplicated from GameOverlay but that's okay
			if (gp.buttons[9].pressed && !pressedStart) {
				grid.musicPlaying = true;
				overlay.gameOverlay.started = true;
				grid.sounds.playMusic(grid.themes[grid.curThemeIdx]);
				grid.loadLevel('Gopher1');
				pressedStart = true;
			} else if (!gp.buttons[9].pressed) {
				pressedStart = false;
			}
			// Music manipulation
			// Duplicated from GameOverlay but that's okay
			if (gp.buttons[BUTTON_X[preset]].pressed && !pressedX) {
				// Switch music
				grid.musicPlaying = true;
				grid.curThemeIdx = (grid.curThemeIdx+1)%grid.themes.length;
				grid.sounds.playMusic(grid.themes[grid.curThemeIdx]);
				pressedX = true;
			} else if (!gp.buttons[BUTTON_X[preset]].pressed) {
				pressedX = false;
			}
			if (gp.buttons[BUTTON_Y[preset]].pressed && !pressedY) {
				// Turn music on/off
				grid.musicPlaying = !grid.musicPlaying;
				if (grid.musicPlaying) {
					grid.sounds.playMusic(grid.themes[grid.curThemeIdx]);
				} else {
					grid.sounds.stopMusic(grid.themes[grid.curThemeIdx]);
				}
				pressedY = true;
			} else if (!gp.buttons[BUTTON_Y[preset]].pressed) {
				pressedY = false;
			}
			// Horizontal Movement
			if (leftPressed(gp, preset) && !prevLeft) {
				canvas.dispatchEvent(
					new KeyboardEvent('keydown', {
						key: 'a',
						code: 'a',
						bubbles: true,
						cancelable: true
					}));
				prevLeft = true;
			} else if (!leftPressed(gp, preset) && prevLeft) {
				canvas.dispatchEvent(
					new KeyboardEvent('keyup', {
						key: 'a',
						code: 'a',
						bubbles: true,
						cancelable: true
					}));
				prevLeft = false;
			}
			if (rightPressed(gp, preset) && !prevRight) {
				canvas.dispatchEvent(
					new KeyboardEvent('keydown', {
						key: 'd',
						code: 'd',
						bubbles: true,
						cancelable: true
					}));
				prevRight = true;
			} else if (!rightPressed(gp, preset) && prevRight) {
				canvas.dispatchEvent(
					new KeyboardEvent('keyup', {
						key: 'd',
						code: 'd',
						bubbles: true,
						cancelable: true
					}));
				prevRight = false;
			}
			// Vertical Movement
			if (upPressed(gp, preset) && !prevUp) {
				canvas.dispatchEvent(
					new KeyboardEvent('keydown', {
						key: 'w',
						code: 'w',
						bubbles: true,
						cancelable: true
					}));
				prevUp = true;
			} else if (!upPressed(gp, preset) && prevUp) {
				canvas.dispatchEvent(
					new KeyboardEvent('keyup', {
						key: 'w',
						code: 'w',
						bubbles: true,
						cancelable: true
					}));
				prevUp = false;
			}
			if (downPressed(gp, preset) && !prevDown) {
				canvas.dispatchEvent(
					new KeyboardEvent('keydown', {
						key: 's',
						code: 's',
						bubbles: true,
						cancelable: true
					}));
				prevDown = true;
			} else if (!downPressed(gp, preset) && prevDown) {
				canvas.dispatchEvent(
					new KeyboardEvent('keyup', {
						key: 's',
						code: 's',
						bubbles: true,
						cancelable: true
					}));
				prevDown = false;
			}
			// Pull crate
			if (gp.buttons[BUTTON_B[preset]].pressed) {
				canvas.dispatchEvent(
					new KeyboardEvent('keydown', {
						key: ' ',
						code: ' ',
						bubbles: true,
						cancelable: true
					}));
				prevCratePull = true;
			} else if (prevCratePull) {
				canvas.dispatchEvent(
					new KeyboardEvent('keyup', {
						key: ' ',
						code: ' ',
						bubbles: true,
						cancelable: true
					}));
				prevCratePull = false;
			}
			// Throw bomb
			if (gp.buttons[BUTTON_A[preset]].pressed) {
				canvas.dispatchEvent(
					new KeyboardEvent('keydown', {
						key: 'e',
						code: 'e',
						bubbles: true,
						cancelable: true
					}));
				prevThrowBomb = true;
			} else if (prevThrowBomb) {
				canvas.dispatchEvent(
					new KeyboardEvent('keyup', {
						key: 'e',
						code: 'e',
						bubbles: true,
						cancelable: true
					}));
				prevThrowBomb = false;
			}
		}

		grid.tick();
		repaint();
		requestAnimationFrame(animate);
	}

	requestAnimationFrame(animate);
});
