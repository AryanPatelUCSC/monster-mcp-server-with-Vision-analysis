import { PARTS } from './parts.js';

export default class MonsterScene extends Phaser.Scene {
    constructor() {
        super('MonsterScene');
        this.commandQueue = [];
        this.monsters = {};       // name -> monster state
        this.ws = null;
        this.connected = false;
    }

    preload() {
        for (const color of PARTS.body.colors) {
            for (const shape of PARTS.body.shapes) {
                const key = `body_${color}${shape}`;
                this.load.image(key, `assets/${key}.png`);
            }
        }
        for (const color of PARTS.arm.colors) {
            for (const shape of PARTS.arm.shapes) {
                const key = `arm_${color}${shape}`;
                this.load.image(key, `assets/${key}.png`);
            }
        }
        for (const color of PARTS.leg.colors) {
            for (const shape of PARTS.leg.shapes) {
                const key = `leg_${color}${shape}`;
                this.load.image(key, `assets/${key}.png`);
            }
        }
        for (const style of PARTS.eye.styles) {
            const key = `eye_${style}`;
            this.load.image(key, `assets/${key}.png`);
        }
        for (const style of PARTS.mouth.styles) {
            const key = style.length === 1 ? `mouth${style}` : `mouth_${style}`;
            this.load.image(key, `assets/${key}.png`);
        }
        for (const color of PARTS.antenna.colors) {
            for (const size of PARTS.antenna.sizes) {
                const key = `detail_${color}_antenna_${size}`;
                this.load.image(key, `assets/${key}.png`);
            }
        }
    }

    create() {
        this.statusText = this.add.text(10, 10, 'waiting for bridge connection...',
            { color: '#888', fontSize: '14px' });
        this.connectToBridge();
    }

    connectToBridge() {
        this.ws = new WebSocket('ws://localhost:8081');

        this.ws.onopen = () => {
            this.connected = true;
            this.statusText.setText('bridge connected');
            this.statusText.setColor('#6f6');
        };

        this.ws.onmessage = (event) => {
            this.commandQueue.push(JSON.parse(event.data));
        };

        this.ws.onclose = () => {
            this.connected = false;
            this.statusText.setText('bridge disconnected — retrying...');
            this.statusText.setColor('#f66');
            setTimeout(() => this.connectToBridge(), 1000);
        };
        this.ws.onerror = () => { /* onclose fires next; retry happens there */ };
    }

    // Updated Update loop to handle Promises (Part 2)
    update() {
        while (this.commandQueue.length > 0) {
            const msg = this.commandQueue.shift();
            try {
                const result = this.executeCommand(msg.command, msg.params);
                if (result instanceof Promise) {
                    result.then((res) => {
                        this.ws.send(JSON.stringify({ id: msg.id, result: res }));
                    }).catch(err => {
                        this.ws.send(JSON.stringify({ id: msg.id, result: `Error: ${err.message}` }));
                    });
                } else {
                    this.ws.send(JSON.stringify({ id: msg.id, result }));
                }
            } catch (err) {
                this.ws.send(JSON.stringify({ id: msg.id, result: `Error executing ${msg.command}: ${err.message}` }));
            }
        }
    }

    mouthKey(style) {
        return style.length === 1 ? `mouth${style}` : `mouth_${style}`;
    }

    nextSpawnPoint() {
        const order = Object.keys(this.monsters).length;
        const x = 150 + ((order * 160) % 650);
        const y = 220 + ((order % 3) * 130);
        return { x, y };
    }

    makeMonsterState(name) {
        const { x, y } = this.nextSpawnPoint();
        const container = this.add.container(x, y);
        const state = {
            name, container, x, y, parts: {}, armTweens: [],
            blinkTimer: null, moveTween: null, legQuiverTween: null, bubbleTimer: null,
        };
        this.monsters[name] = state;
        return state;
    }

    getMonster(name, { create = false } = {}) {
        if (this.monsters[name]) return this.monsters[name];
        if (create) return this.makeMonsterState(name);
        return null;
    }

    stopArmTweens(state) {
        for (const t of state.armTweens) t.remove();
        state.armTweens = [];
    }

    stopBlink(state) {
        if (state.blinkTimer) {
            state.blinkTimer.remove(false);
            state.blinkTimer = null;
        }
    }

    stopBubbleTimer(state) {
        if (state.bubbleTimer) {
            state.bubbleTimer.remove(false);
            state.bubbleTimer = null;
        }
    }

    destroyMonster(state) {
        this.stopArmTweens(state);
        this.stopBlink(state);
        this.stopBubbleTimer(state);
        if (state.moveTween) state.moveTween.remove();
        if (state.legQuiverTween) state.legQuiverTween.remove();
        state.container.destroy();
        delete this.monsters[state.name];
    }

    clearAllMonsters() {
        for (const state of Object.values(this.monsters)) {
            this.destroyMonster(state);
        }
        this.monsters = {};
    }

    startArmWave(state) {
        this.stopArmTweens(state);
        const [left, right] = state.parts.arms;
        state.armTweens.push(this.tweens.add({
            targets: left, angle: { from: -10, to: 10 },
            duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        }));
        state.armTweens.push(this.tweens.add({
            targets: right, angle: { from: 10, to: -10 },
            duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 150,
        }));
    }

    scheduleBlink(state) {
        this.stopBlink(state);
        const delay = Phaser.Math.Between(1800, 4500);
        state.blinkTimer = this.time.delayedCall(delay, () => {
            for (const eye of state.parts.eyes || []) {
                this.tweens.add({
                    targets: eye, scaleY: 0.05, duration: 70, yoyo: true, ease: 'Sine.easeInOut',
                });
            }
            this.scheduleBlink(state);
        });
    }

    showSpeechBubble(state, text, duration) {
        if (state.parts.speechBubble) {
            state.parts.speechBubble.bg.destroy();
            state.parts.speechBubble.text.destroy();
            state.parts.speechBubble = null;
        }
        this.stopBubbleTimer(state);

        const label = this.add.text(0, 0, text, {
            color: '#111', fontSize: '14px', fontFamily: 'sans-serif', wordWrap: { width: 180 },
        }).setOrigin(0.5);

        const padX = 10, padY = 6;
        const w = label.width + padX * 2, h = label.height + padY * 2;
        const bubbleY = -160;

        const bg = this.add.graphics();
        bg.fillStyle(0xffffff, 0.95);
        bg.lineStyle(2, 0x111111, 1);
        bg.fillRoundedRect(-w / 2, bubbleY - h / 2, w, h, 8);
        bg.strokeRoundedRect(-w / 2, bubbleY - h / 2, w, h, 8);
        bg.fillTriangle(-6, bubbleY + h / 2 - 1, 6, bubbleY + h / 2 - 1, 0, bubbleY + h / 2 + 12);
        bg.lineStyle(2, 0x111111, 1);
        bg.strokeTriangle(-6, bubbleY + h / 2 - 1, 6, bubbleY + h / 2 - 1, 0, bubbleY + h / 2 + 12);

        label.setPosition(0, bubbleY);
        state.container.add(bg);
        state.container.add(label);
        state.parts.speechBubble = { bg, text: label };

        state.bubbleTimer = this.time.delayedCall(duration, () => {
            bg.destroy();
            label.destroy();
            state.parts.speechBubble = null;
            state.bubbleTimer = null;
        });
    }

    // Helper to apply the new expressive capabilities (Part 1)
    applyExpressiveParams(part, params) {
        if (!params) return;
        if (params.tint) part.setTint(parseInt(params.tint.slice(1), 16));
        if (params.scale) part.setScale(params.scale);
        if (params.angle) part.setAngle(params.angle);
        if (params.dx) part.x += params.dx;
        if (params.dy) part.y += params.dy;
    }

    executeCommand(command, params) {
        const name = params && params.name ? params.name : 'monster';

        switch (command) {
            case 'take_screenshot': {
                return new Promise((resolve) => {
                    this.game.renderer.snapshot((image) => {
                        resolve(image.src.split(',')[1]);
                    });
                });
            }

            case 'clear_monster': {
                if (params && params.name) {
                    const state = this.getMonster(name);
                    if (!state) return `No monster named "${name}" to clear.`;
                    this.destroyMonster(state);
                    return `Cleared monster "${name}".`;
                }
                this.clearAllMonsters();
                return 'All monsters cleared.';
            }

            case 'create_body': {
                let state = this.getMonster(name);
                if (state) this.destroyMonster(state);
                state = this.makeMonsterState(name);
                const key = `body_${params.color}${params.shape}`;
                state.parts.body = this.add.image(0, 0, key);
                this.applyExpressiveParams(state.parts.body, params);
                state.container.add(state.parts.body);
                return `Created a ${params.color} type-${params.shape} body for "${name}".`;
            }

            case 'add_arms': {
                const state = this.getMonster(name);
                if (!state) return `No monster named "${name}" — call create_body first.`;
                const key = `arm_${params.color}${params.pose}`;
                if (state.parts.arms) {
                    this.stopArmTweens(state);
                    for (const arm of state.parts.arms) arm.destroy();
                }
                const offset = PARTS.arm.offset;
                const left = this.add.image(-offset.x, offset.y, key);
                left.setFlipX(true);
                const right = this.add.image(offset.x, offset.y, key);
                
                this.applyExpressiveParams(left, params);
                this.applyExpressiveParams(right, params);
                // Correct mirroring for dx overrides on right arm
                if (params.dx) right.x = offset.x - params.dx; 
                
                state.container.add([left, right]);
                state.parts.arms = [left, right];
                this.startArmWave(state);
                return `Added ${params.color} ${params.pose}-pose arms to "${name}".`;
            }

            case 'add_legs': {
                const state = this.getMonster(name);
                if (!state) return `No monster named "${name}" — call create_body first.`;
                const key = `leg_${params.color}${params.pose}`;
                if (state.parts.legs) {
                    for (const leg of state.parts.legs) leg.destroy();
                }
                const offset = PARTS.leg.offset;
                const left = this.add.image(-offset.x, offset.y, key);
                left.setFlipX(true);
                const right = this.add.image(offset.x, offset.y, key);
                
                this.applyExpressiveParams(left, params);
                this.applyExpressiveParams(right, params);
                if (params.dx) right.x = offset.x - params.dx;

                state.container.add([left, right]);
                state.parts.legs = [left, right];
                return `Added ${params.color} ${params.pose}-pose legs to "${name}".`;
            }

            case 'add_eyes': {
                const state = this.getMonster(name);
                if (!state) return `No monster named "${name}" — call create_body first.`;
                const key = `eye_${params.style}`;
                if (state.parts.eyes) {
                    for (const eye of state.parts.eyes) eye.destroy();
                }
                const { offset, spacing } = PARTS.eye;
                const count = params.count;
                const eyes = [];
                const startX = -(spacing * (count - 1)) / 2;
                for (let i = 0; i < count; i++) {
                    const x = startX + i * spacing;
                    const eye = this.add.image(x, offset.y, key);
                    this.applyExpressiveParams(eye, params);
                    // Override X to respect standard spacing after generic applying
                    if (params.dx) eye.x = x + params.dx; 
                    eyes.push(eye);
                }
                state.container.add(eyes);
                state.parts.eyes = eyes;
                this.scheduleBlink(state);
                return `Added ${count} ${params.style} eye${count > 1 ? 's' : ''} to "${name}".`;
            }

            case 'add_mouth': {
                const state = this.getMonster(name);
                if (!state) return `No monster named "${name}" — call create_body first.`;
                const key = this.mouthKey(params.style);
                if (state.parts.mouth) state.parts.mouth.destroy();
                const offset = PARTS.mouth.offset;
                const mouth = this.add.image(offset.x, offset.y, key);
                this.applyExpressiveParams(mouth, params);
                state.container.add(mouth);
                state.parts.mouth = mouth;
                return `Added a ${params.style} mouth to "${name}".`;
            }

            case 'add_antennas': {
                const state = this.getMonster(name);
                if (!state) return `No monster named "${name}" — call create_body first.`;
                if (state.parts.antennas) {
                    for (const ant of state.parts.antennas) ant.destroy();
                }
                const color = params.color || 'dark';
                const size = params.size || 'small';
                const key = `detail_${color}_antenna_${size}`;
                const { offset, spacing } = PARTS.antenna;
                const count = params.count;
                const antennas = [];
                const startX = -(spacing * (count - 1)) / 2;
                for (let i = 0; i < count; i++) {
                    const x = startX + i * spacing;
                    const ant = this.add.image(x, offset.y, key);
                    this.applyExpressiveParams(ant, params);
                    if (params.dx) ant.x = x + params.dx;
                    antennas.push(ant);
                }
                state.container.add(antennas);
                state.parts.antennas = antennas;
                return `Added ${count} ${color} ${size} antenna${count > 1 ? 's' : ''} to "${name}".`;
            }

            case 'move_monster': {
                const state = this.getMonster(name);
                if (!state) return `No monster named "${name}" — call create_body first.`;
                const duration = params.duration || 800;
                const targetX = Phaser.Math.Clamp(params.x, 40, 760);
                const targetY = Phaser.Math.Clamp(params.y, 40, 560);

                if (state.moveTween) state.moveTween.remove();
                if (state.legQuiverTween) state.legQuiverTween.remove();

                if (state.parts.legs) {
                    state.legQuiverTween = this.tweens.add({
                        targets: state.parts.legs,
                        angle: { from: -6, to: 6 },
                        duration: 160,
                        yoyo: true,
                        repeat: -1,
                    });
                }

                state.moveTween = this.tweens.add({
                    targets: state.container,
                    x: targetX,
                    y: targetY,
                    duration,
                    ease: 'Sine.easeInOut',
                    onComplete: () => {
                        state.x = targetX;
                        state.y = targetY;
                        if (state.legQuiverTween) {
                            state.legQuiverTween.remove();
                            state.legQuiverTween = null;
                            if (state.parts.legs) {
                                for (const leg of state.parts.legs) leg.setAngle(0);
                            }
                        }
                    },
                });
                return `Moving "${name}" to (${targetX}, ${targetY}).`;
            }

            case 'add_speech_bubble': {
                const state = this.getMonster(name);
                if (!state) return `No monster named "${name}" — call create_body first.`;
                const duration = params.duration || 3000;
                this.showSpeechBubble(state, params.text, duration);
                return `"${name}" says: "${params.text}"`;
            }

            case 'roar_monster': {
                const state = this.getMonster(name);
                if (!state) return `No monster named "${name}" — call create_body first.`;
                const message = params.message || 'ROAAAR!!!';

                this.cameras.main.shake(250, 0.012);
                this.tweens.add({
                    targets: state.container,
                    scaleX: { from: 1, to: 1.18 },
                    scaleY: { from: 1, to: 1.18 },
                    duration: 120,
                    yoyo: true,
                    ease: 'Quad.easeOut',
                });

                if (state.parts.eyes) {
                    for (const eye of state.parts.eyes) eye.setTint(0xff2222);
                    this.time.delayedCall(600, () => {
                        for (const eye of state.parts.eyes || []) {
                            if (eye.active) eye.clearTint();
                        }
                    });
                }

                this.showSpeechBubble(state, message, 1500);
                return `"${name}" roars: "${message}"`;
            }

            case 'get_monster_state': {
                const summarize = (state) => {
                    const summary = {};
                    for (const [part, value] of Object.entries(state.parts)) {
                        if (Array.isArray(value)) {
                            summary[part] = value.map((v) => v.texture ? v.texture.key : undefined);
                        } else if (value && value.texture) {
                            summary[part] = value.texture.key;
                        } else if (part === 'speechBubble' && value) {
                            summary[part] = value.text.text;
                        }
                    }
                    summary.position = { x: Math.round(state.x), y: Math.round(state.y) };
                    return summary;
                };

                if (params && params.name) {
                    const state = this.getMonster(name);
                    if (!state) return `No monster named "${name}".`;
                    return JSON.stringify(summarize(state));
                }
                const all = {};
                for (const [n, state] of Object.entries(this.monsters)) {
                    all[n] = summarize(state);
                }
                return JSON.stringify(all);
            }

            case 'list_monsters': {
                const names = Object.keys(this.monsters);
                if (names.length === 0) return 'No monsters exist yet.';
                return names
                    .map((n) => {
                        const s = this.monsters[n];
                        return `${n} @ (${Math.round(s.x)}, ${Math.round(s.y)})`;
                    })
                    .join(', ');
            }

            case 'build_monster': {
                let state = this.getMonster(name);
                if (state) this.destroyMonster(state);
                state = this.makeMonsterState(name);

                const bodyKey = `body_${params.body_color}${params.body_shape}`;
                state.parts.body = this.add.image(0, 0, bodyKey);
                this.applyExpressiveParams(state.parts.body, params);
                state.container.add(state.parts.body);

                if (params.arm_color && params.arm_pose) {
                    const key = `arm_${params.arm_color}${params.arm_pose}`;
                    const offset = PARTS.arm.offset;
                    const left = this.add.image(-offset.x, offset.y, key);
                    left.setFlipX(true);
                    const right = this.add.image(offset.x, offset.y, key);
                    this.applyExpressiveParams(left, params);
                    this.applyExpressiveParams(right, params);
                    if (params.dx) right.x = offset.x - params.dx;
                    state.container.add([left, right]);
                    state.parts.arms = [left, right];
                    this.startArmWave(state);
                }

                if (params.leg_color && params.leg_pose) {
                    const key = `leg_${params.leg_color}${params.leg_pose}`;
                    const offset = PARTS.leg.offset;
                    const left = this.add.image(-offset.x, offset.y, key);
                    left.setFlipX(true);
                    const right = this.add.image(offset.x, offset.y, key);
                    this.applyExpressiveParams(left, params);
                    this.applyExpressiveParams(right, params);
                    if (params.dx) right.x = offset.x - params.dx;
                    state.container.add([left, right]);
                    state.parts.legs = [left, right];
                }

                if (params.eye_count && params.eye_style) {
                    const key = `eye_${params.eye_style}`;
                    const { offset, spacing } = PARTS.eye;
                    const count = params.eye_count;
                    const eyes = [];
                    const startX = -(spacing * (count - 1)) / 2;
                    for (let i = 0; i < count; i++) {
                        const x = startX + i * spacing;
                        const eye = this.add.image(x, offset.y, key);
                        this.applyExpressiveParams(eye, params);
                        if (params.dx) eye.x = x + params.dx;
                        eyes.push(eye);
                    }
                    state.container.add(eyes);
                    state.parts.eyes = eyes;
                    this.scheduleBlink(state);
                }

                if (params.mouth_style) {
                    const key = this.mouthKey(params.mouth_style);
                    const offset = PARTS.mouth.offset;
                    const mouth = this.add.image(offset.x, offset.y, key);
                    this.applyExpressiveParams(mouth, params);
                    state.container.add(mouth);
                    state.parts.mouth = mouth;
                }

                if (params.antenna_count) {
                    const color = params.antenna_color || params.arm_color || 'dark';
                    const size = params.antenna_size || 'small';
                    const key = `detail_${color}_antenna_${size}`;
                    const { offset, spacing } = PARTS.antenna;
                    const count = params.antenna_count;
                    const antennas = [];
                    const startX = -(spacing * (count - 1)) / 2;
                    for (let i = 0; i < count; i++) {
                        const x = startX + i * spacing;
                        const ant = this.add.image(x, offset.y, key);
                        this.applyExpressiveParams(ant, params);
                        if (params.dx) ant.x = x + params.dx;
                        antennas.push(ant);
                    }
                    state.container.add(antennas);
                    state.parts.antennas = antennas;
                }

                return `Built a ${params.body_color} type-${params.body_shape} monster named "${name}".`;
            }

            default:
                return `Unknown command: ${command}`;
        }
    }
}