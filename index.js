import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { WebSocketServer } from 'ws';
import * as z from 'zod';
import { PARTS } from './parts.js';
import fs from 'fs';

// Create the server
const server = new McpServer({
    name: 'phaser-monster-tools',
    version: '1.0.0',
});

// --- WebSocket bridge to the Phaser game ---
const wss = new WebSocketServer({ port: 8081 });
let gameSocket = null;
const pending = new Map();
let nextId = 1;

wss.on('connection', (ws) => {
    console.error('[bridge] Phaser game connected');
    gameSocket = ws;

    ws.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        const resolve = pending.get(msg.id);
        if (resolve) {
            resolve(msg);
            pending.delete(msg.id);
        }
    });

    ws.on('close', () => {
        console.error('[bridge] game disconnected');
        if (gameSocket === ws) gameSocket = null;
    });
});

function sendToGame(command, params = {}) {
    return new Promise((resolve, reject) => {
        if (!gameSocket) {
            reject(new Error('No game connected. Is the game page open in your browser?'));
            return;
        }
        const id = nextId++;
        pending.set(id, resolve);
        gameSocket.send(JSON.stringify({ id, command, params }));

        setTimeout(() => {
            if (pending.delete(id)) {
                reject(new Error('Game did not respond within 5 seconds.'));
            }
        }, 5000);
    });
}

// --- Reusable Expressive Schema for Part 1 ---
const expressiveParams = {
    tint: z.string().optional().describe('A hex color string like "#8833ff", applied with setTint()'),
    scale: z.number().optional().describe('Scale multiplier, e.g., 1.5 for larger'),
    angle: z.number().optional().describe('Rotation in degrees'),
    dx: z.number().optional().describe('Positional X nudge relative to default attachment'),
    dy: z.number().optional().describe('Positional Y nudge relative to default attachment'),
};

// --- Register tools ---

server.registerTool(
    'create_body',
    {
        description: 'Create the monster body. Must be called before adding any other parts. Replaces any existing monster with the same name.',
        inputSchema: z.object({
            color: z.enum(['blue', 'green', 'red', 'yellow', 'dark']).describe('Body color, dark=brown'),
            shape: z.enum(['A', 'B', 'C', 'D', 'E', 'F']).describe('Body shape variant: A=round, B=tall, C=wide, D=blob, E=long body, F=long body with hair tufts'),
            name: z.string().optional().describe('Name for this monster. Defaults to "monster".'),
            ...expressiveParams
        }),
    },
    async (params) => {
        try {
            const reply = await sendToGame('create_body', params);
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'clear_monster',
    {
        description: 'Remove a monster and its parts. If no name is given, clears every monster on the canvas.',
        inputSchema: z.object({
            name: z.string().optional().describe('Name of the monster to clear. Omit to clear all monsters.'),
        }),
    },
    async ({ name } = {}) => {
        try {
            const reply = await sendToGame('clear_monster', { name });
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'add_eyes',
    {
        description: 'Add eyes to the monster. Eyes will blink automatically.',
        inputSchema: z.object({
            count: z.number().int().min(1).describe('The number of eyes to add (e.g., 1, 2, 3)'),
            style: z.enum(PARTS.eye.styles).describe('Eye style.'),
            name: z.string().optional().describe('Which monster to modify. Defaults to "monster".'),
            ...expressiveParams
        }),
    },
    async (params) => {
        try {
            const reply = await sendToGame('add_eyes', params);
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'add_mouth',
    {
        description: 'Add a mouth to the monster.',
        inputSchema: z.object({
            style: z.enum(PARTS.mouth.styles).describe('Mouth style.'),
            name: z.string().optional().describe('Which monster to modify. Defaults to "monster".'),
            ...expressiveParams
        }),
    },
    async (params) => {
        try {
            const reply = await sendToGame('add_mouth', params);
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'add_arms',
    {
        description: 'Add a mirrored pair of arms to the monster. Arms will idle-wave automatically.',
        inputSchema: z.object({
            color: z.enum(['blue', 'green', 'red', 'yellow', 'dark']).describe('Arm color'),
            pose: z.enum(['A', 'B', 'C', 'D', 'E']).describe('Arm pose variant'),
            name: z.string().optional().describe('Which monster to modify. Defaults to "monster".'),
            ...expressiveParams
        }),
    },
    async (params) => {
        try {
            const reply = await sendToGame('add_arms', params);
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'add_legs',
    {
        description: 'Add a mirrored pair of legs to the monster.',
        inputSchema: z.object({
            color: z.enum(['blue', 'green', 'red', 'yellow', 'dark']).describe('Leg color'),
            pose: z.enum(['A', 'B', 'C', 'D', 'E']).describe('Leg pose variant'),
            name: z.string().optional().describe('Which monster to modify. Defaults to "monster".'),
            ...expressiveParams
        }),
    },
    async (params) => {
        try {
            const reply = await sendToGame('add_legs', params);
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'add_antennas',
    {
        description: 'Add antennas to the monster.',
        inputSchema: z.object({
            count: z.number().int().min(1).describe('The number of antennas to add'),
            color: z.enum(['blue', 'green', 'red', 'yellow', 'dark']).optional().describe('Antenna color'),
            size: z.enum(['small', 'large']).optional().describe('Antenna size'),
            name: z.string().optional().describe('Which monster to modify. Defaults to "monster".'),
            ...expressiveParams
        }),
    },
    async (params) => {
        try {
            const reply = await sendToGame('add_antennas', params);
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'build_monster',
    {
        description: 'An all-in-one command that takes a complete monster specification and builds the whole thing at once.',
        inputSchema: z.object({
            body_color: z.enum(['blue', 'green', 'red', 'yellow', 'dark']).describe('Body color'),
            body_shape: z.enum(['A', 'B', 'C', 'D', 'E', 'F']).describe('Body shape variant'),
            eye_count: z.number().int().min(1).optional().describe('Number of eyes'),
            eye_style: z.string().optional().describe('Style of eyes'),
            mouth_style: z.string().optional().describe('Style of mouth'),
            arm_color: z.enum(['blue', 'green', 'red', 'yellow', 'dark']).optional().describe('Arm color'),
            arm_pose: z.string().optional().describe('Arm pose'),
            leg_color: z.enum(['blue', 'green', 'red', 'yellow', 'dark']).optional().describe('Leg color'),
            leg_pose: z.string().optional().describe('Leg pose'),
            antenna_count: z.number().int().min(1).optional().describe('Number of antennas'),
            antenna_color: z.enum(['blue', 'green', 'red', 'yellow', 'dark']).optional().describe('Antenna color'),
            antenna_size: z.enum(['small', 'large']).optional().describe('Antenna size'),
            name: z.string().optional().describe('Name for this monster. Defaults to "monster".'),
            ...expressiveParams
        }),
    },
    async (params) => {
        try {
            const reply = await sendToGame('build_monster', params);
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'get_monster_state',
    {
        description: 'Returns a JSON description of every part currently on a monster.',
        inputSchema: z.object({
            name: z.string().optional().describe('Which monster to inspect. Omit to get all monsters.'),
        }),
    },
    async ({ name } = {}) => {
        try {
            const reply = await sendToGame('get_monster_state', { name });
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'list_monsters',
    {
        description: 'List the names and positions of every monster currently on the canvas.',
        inputSchema: z.object({}),
    },
    async () => {
        try {
            const reply = await sendToGame('list_monsters', {});
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'move_monster',
    {
        description: 'Smoothly move a monster to a new position on the 800x600 canvas.',
        inputSchema: z.object({
            x: z.number().min(0).max(800).describe('Target X coordinate (0-800)'),
            y: z.number().min(0).max(600).describe('Target Y coordinate (0-600)'),
            duration: z.number().int().min(100).optional().describe('Travel time in milliseconds (default 800)'),
            name: z.string().optional().describe('Which monster to move. Defaults to "monster".'),
        }),
    },
    async ({ x, y, duration, name }) => {
        try {
            const reply = await sendToGame('move_monster', { x, y, duration, name });
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'add_speech_bubble',
    {
        description: 'Show a speech bubble with text above a monster for a few seconds.',
        inputSchema: z.object({
            text: z.string().describe('The text the monster says'),
            duration: z.number().int().min(200).optional().describe('How long the bubble stays visible, in milliseconds (default 3000)'),
            name: z.string().optional().describe('Which monster should speak. Defaults to "monster".'),
        }),
    },
    async ({ text, duration, name }) => {
        try {
            const reply = await sendToGame('add_speech_bubble', { text, duration, name });
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

server.registerTool(
    'roar_monster',
    {
        description: 'Make a monster roar: shakes the camera, flashes its eyes red, and shows a shouted speech bubble.',
        inputSchema: z.object({
            message: z.string().optional().describe('What the monster shouts (default "ROAAAR!!!")'),
            name: z.string().optional().describe('Which monster should roar. Defaults to "monster".'),
        }),
    },
    async ({ message, name }) => {
        try {
            const reply = await sendToGame('roar_monster', { message, name });
            return { content: [{ type: 'text', text: reply.result }] };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

// --- Part 2: Give the Agent Eyes ---
let shotCount = 0;
server.registerTool(
    'take_screenshot',
    {
        description: 'Capture an image of the current monster so you can see your work. Use this after building to evaluate the design.',
        inputSchema: z.object({}),
    },
    async () => {
        try {
            const reply = await sendToGame('take_screenshot');
            const b64 = reply.result;

            fs.mkdirSync('gallery', { recursive: true });
            fs.writeFileSync(`gallery/monster_${++shotCount}.png`, Buffer.from(b64, 'base64'));

            return {
                content: [{ type: 'image', data: b64, mimeType: 'image/png' }]
            };
        } catch (err) {
            return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
        }
    }
);

// --- Part 3: Give the Agent Memory ---
const NOTES_FILE = 'design_notes.json';

function loadNotes() {
    if (!fs.existsSync(NOTES_FILE)) {
        return [];
    }
    const text = fs.readFileSync(NOTES_FILE, 'utf8');
    return JSON.parse(text);
}

server.registerTool(
    'remember',
    {
        description: 'Store a design lesson you have learned, so future design sessions can benefit from it. Lessons should be specific and actionable, e.g. "tints below #444444 make parts hard to distinguish against the dark background", not vague, e.g. "use good colors".',
        inputSchema: z.object({
            lesson: z.string().describe('The design lesson to store'),
        }),
    },
    async ({ lesson }) => {
        const notes = loadNotes();
        notes.push({
            timestamp: new Date().toISOString(),
            lesson: lesson,
        });
        fs.writeFileSync(NOTES_FILE, JSON.stringify(notes, null, 2));
        console.error(`[memory] stored lesson #${notes.length}`);
        return {
            content: [{ type: 'text', text: `Lesson stored. You now have ${notes.length} lessons.` }]
        };
    }
);

server.registerTool(
    'recall',
    {
        description: 'Retrieve all previously stored design lessons. Use this at the start of a session to inform your design.',
        inputSchema: z.object({}),
    },
    async () => {
        const notes = loadNotes();
        if (notes.length === 0) {
            return { content: [{ type: 'text', text: 'No lessons remembered yet.' }] };
        }
        
        const formattedNotes = notes.map((n, i) => `${i + 1}. [${n.timestamp}] ${n.lesson}`).join('\n');
        return {
            content: [{ type: 'text', text: `Here are your remembered lessons:\n${formattedNotes}` }]
        };
    }
);

// -- Start the server on stdio --
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('MCP server running — waiting for connections.');
}

main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
});