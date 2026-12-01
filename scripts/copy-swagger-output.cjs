const { copyFileSync, mkdirSync } = require('node:fs');
const { dirname, resolve } = require('node:path');

const source = resolve(__dirname, '../src/main/config/swagger-output.json');
const destination = resolve(__dirname, '../dist/src/main/config/swagger-output.json');

mkdirSync(dirname(destination), { recursive: true });
copyFileSync(source, destination);
