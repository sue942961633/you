const fs = require('fs');
const path = require('path');

const filePath = 'D:/0AI/视觉小说搭建包/Kimetsu-VN-Fanwai/data/script.js';
let content = fs.readFileSync(filePath, 'utf8');

// Remove the window.GAME_SCRIPT = prefix and trailing ;
const prefix = 'window.GAME_SCRIPT = ';
const suffix = ';';

let jsonString = content.trim();
if (jsonString.startsWith(prefix)) {
    jsonString = jsonString.substring(prefix.length);
}
if (jsonString.endsWith(suffix)) {
    jsonString = jsonString.substring(0, jsonString.length - suffix.length);
}

let gameScript;
try {
    gameScript = JSON.parse(jsonString);
} catch (e) {
    console.error("Failed to parse JSON:", e);
    // Maybe it's not pure JSON but a JS object. Let's try eval-ing it in a safe way if possible,
    // but usually these files are JSON-compatible.
    // If it fails, I might need to clean it more.
    process.exit(1);
}

function toFriendlyName(id) {
    return id.split(/[_-]/).map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

if (gameScript.scenes) {
    for (const id in gameScript.scenes) {
        let scene = gameScript.scenes[id];

        // 1. Convert Array to Object
        if (Array.isArray(scene)) {
            gameScript.scenes[id] = {
                name: toFriendlyName(id),
                script: scene
            };
            scene = gameScript.scenes[id].script;
        } else if (scene.script && Array.isArray(scene.script)) {
            scene = scene.script;
        }

        // 2. Convert src to id in commands
        if (Array.isArray(scene)) {
            scene.forEach(command => {
                if (command && typeof command === 'object') {
                    if ('src' in command) {
                        command.id = command.src;
                        delete command.src;
                    }
                    // Check nested objects if any (like in choices)
                    if (command.options && Array.isArray(command.options)) {
                        command.options.forEach(opt => {
                            if (opt.src) {
                                opt.id = opt.src;
                                delete opt.src;
                            }
                        });
                    }
                }
            });
        }
    }
}

const result = prefix + JSON.stringify(gameScript, null, 2) + suffix;
fs.writeFileSync(filePath, result, 'utf8');
console.log("Successfully updated script.js");
