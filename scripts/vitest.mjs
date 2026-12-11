#!/usr/bin/env node
/**
 * Roda o Vitest com a letra do drive em MAIÚSCULA no cwd (Windows).
 *
 * Com o cwd em "d:\..." (comum no terminal do VS Code e no Git Bash), o Vite resolve
 * caminhos pelo realpath nativo ("D:\...") enquanto o Node mantém "d:\..."; o runner do
 * Vitest acaba carregado duas vezes e todo teste falha com "failed to find the runner".
 * Fora do Windows (ou com o cwd já em maiúscula) é só um repasse.
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
// vitest.mjs não está no 'exports' do pacote: localiza pela pasta do package.json.
const pacote = createRequire(path.join(cwd, 'package.json')).resolve('vitest/package.json');
const bin = path.join(path.dirname(pacote), 'vitest.mjs');
const r = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
process.exit(r.status ?? 1);
