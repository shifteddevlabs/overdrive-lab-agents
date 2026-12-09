#!/usr/bin/env node
'use strict';
const { main } = require('../src/installer');
main(process.argv.slice(2), {
  stdin: process.stdin,
  stdout: process.stdout,
  stderr: process.stderr,
}).then(
  (code) => { process.exitCode = code; },
  (err) => { process.stderr.write(`Error: ${err && err.message ? err.message : err}\n`); process.exitCode = 1; },
);
