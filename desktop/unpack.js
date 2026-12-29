// node unpack.js : puts the game files from game-update.zip into ./game, checked against the signature
const { Updates } = require('./files.js'), fs = require('fs'), path = require('path'), z = ['../release', '..'].map(q => path.join(__dirname, q, 'game-update.')).find(q => fs.existsSync(q + 'sig')), g = path.join(__dirname, 'game');
fs.rmSync(g, { recursive: true, force: true }); console.log('game version', new Updates(path.join(__dirname, 'none'), __dirname, fs.readFileSync(path.join(__dirname, 'public.pem'))).install(fs.readFileSync(z + 'zip'), fs.readFileSync(z + 'sig')));
