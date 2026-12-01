#!/usr/bin/env node
import { coreHealth } from '../core/index.js';

const args = process.argv.slice(2);
if (args[0] === '--version' || args[0] === '-v') {
  console.log(coreHealth().version);
} else {
  console.log('serviceledger', JSON.stringify(coreHealth()));
}
