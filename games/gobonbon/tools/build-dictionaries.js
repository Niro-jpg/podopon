#!/usr/bin/env node
/*
 * Genera le liste di parole usate dal gioco (data/words/<lang>.txt.gz)
 * partendo dai dizionari Hunspell (.dic + .aff) o da liste di parole semplici.
 *
 * Uso:  node tools/build-dictionaries.js <cartella-sorgenti>
 *
 * La cartella deve contenere:
 *   it_IT.dic/.aff  es_ES.dic/.aff  fr.dic/.aff  de.dic/.aff  (LibreOffice dictionaries)
 *   enable1.txt                                              (ENABLE word list, pubblico dominio)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { normalizeWord } = require('../server/normalize');

const MIN_LEN = 3;
const MAX_LEN = 16;

// ---------------------------------------------------------------- Hunspell
function parseFlags(str, flagType) {
  if (!str) return [];
  if (flagType === 'long') {
    const out = [];
    for (let i = 0; i < str.length; i += 2) out.push(str.slice(i, i + 2));
    return out;
  }
  if (flagType === 'num') return str.split(',').filter(Boolean);
  return Array.from(str); // 'char' e 'UTF-8'
}

function compileCond(cond, type) {
  if (!cond || cond === '.') return null;
  // le condizioni Hunspell sono un sottoinsieme delle regex
  const safe = cond.replace(/[\\^$+*?(){}|]/g, (c) => (c === '^' ? '^' : '\\' + c))
    .replace(/\[\\\^/g, '[^');
  return type === 'SFX' ? new RegExp(safe + '$', 'u') : new RegExp('^' + safe, 'u');
}

function parseAff(text) {
  const lines = text.split(/\r?\n/);
  const aff = { flagType: 'char', rules: new Map(), aliases: null, opts: {} };
  const pending = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].replace(/^﻿/, '').trim().split(/\s+/);
    const k = parts[0];
    if (!k || k.startsWith('#')) continue;
    if (k === 'FLAG') aff.flagType = parts[1];
    else if (k === 'AF' && parts.length === 2 && /^\d+$/.test(parts[1]) && !aff.aliases) {
      const n = +parts[1];
      aff.aliases = [null];
      for (let j = 1; j <= n; j++) aff.aliases.push(lines[i + j].trim().split(/\s+/)[1] || '');
      i += n;
    } else if (['NEEDAFFIX', 'ONLYINCOMPOUND', 'FORBIDDENWORD', 'CIRCUMFIX', 'NEEDAFFIX'].includes(k)) {
      aff.opts[k] = parts[1];
    } else if ((k === 'PFX' || k === 'SFX') && parts.length >= 4 && /^[YN]$/.test(parts[2]) && /^\d+$/.test(parts[3])) {
      const n = +parts[3];
      const rule = { type: k, cross: parts[2] === 'Y', entries: [] };
      for (let j = 1; j <= n; j++) {
        const p = lines[i + j].trim().split(/\s+/);
        const strip = p[2] === '0' ? '' : p[2];
        let [add, cont] = splitAffixAdd(p[3]);
        if (add === '0') add = '';
        rule.entries.push({ strip, add, cont, cond: compileCond(p[4] || '.', k) });
      }
      pending.push([parts[1], rule]);
      i += n;
    }
  }
  for (const [flag, rule] of pending) {
    for (const e of rule.entries) e.cont = expandFlags(aff, e.cont);
    if (!aff.rules.has(flag)) aff.rules.set(flag, rule);
  }
  return aff;
}

function splitAffixAdd(s) {
  const idx = s.indexOf('/');
  if (idx < 0) return [s, ''];
  return [s.slice(0, idx), s.slice(idx + 1)];
}

function expandFlags(aff, str) {
  if (!str) return [];
  if (aff.aliases && /^\d+$/.test(str)) return parseFlags(aff.aliases[+str] || '', aff.flagType);
  return parseFlags(str, aff.flagType);
}

function applyRule(word, rule, e) {
  if (rule.type === 'SFX') {
    if (e.strip && !word.endsWith(e.strip)) return null;
    if (e.cond && !e.cond.test(word)) return null;
    return word.slice(0, word.length - e.strip.length) + e.add;
  }
  if (e.strip && !word.startsWith(e.strip)) return null;
  if (e.cond && !e.cond.test(word)) return null;
  return e.add + word.slice(e.strip.length);
}

function expandHunspell(dicText, aff, out, { keepCapitalized }) {
  const { NEEDAFFIX, ONLYINCOMPOUND, FORBIDDENWORD, CIRCUMFIX } = aff.opts;
  const lines = dicText.split(/\r?\n/);
  const emit = (w) => out.push(w);
  for (let li = 1; li < lines.length; li++) {
    const raw = lines[li];
    if (!raw || raw.startsWith('/') || raw.startsWith('#')) continue;
    const token = raw.split(/[\t ]/)[0];
    const slash = token.search(/(?<!\\)\//);
    const stem = (slash < 0 ? token : token.slice(0, slash)).replace(/\\\//g, '/');
    const flags = slash < 0 ? [] : expandFlags(aff, token.slice(slash + 1));
    if (!stem) continue;
    if (!keepCapitalized && stem[0] !== stem[0].toLowerCase()) continue;
    if (FORBIDDENWORD && flags.includes(FORBIDDENWORD)) continue;
    if (ONLYINCOMPOUND && flags.includes(ONLYINCOMPOUND)) continue;
    if (!(NEEDAFFIX && flags.includes(NEEDAFFIX))) emit(stem);

    const pfxFlags = flags.filter((f) => aff.rules.get(f)?.type === 'PFX');
    const sfxFlags = flags.filter((f) => aff.rules.get(f)?.type === 'SFX');

    const applyPrefixes = (word, pflags, needSuffixCircumfix) => {
      for (const pf of pflags) {
        const pr = aff.rules.get(pf);
        if (!pr || pr.type !== 'PFX') continue;
        for (const pe of pr.entries) {
          if (CIRCUMFIX && pe.cont.includes(CIRCUMFIX) !== !!needSuffixCircumfix) continue;
          const w = applyRule(word, pr, pe);
          if (w && !(NEEDAFFIX && pe.cont.includes(NEEDAFFIX))) emit(w);
        }
      }
    };

    // suffissi (con un livello di continuazione) + incrocio con prefissi
    for (const sf of sfxFlags) {
      const r = aff.rules.get(sf);
      for (const e of r.entries) {
        const w = applyRule(stem, r, e);
        if (!w) continue;
        const circ = CIRCUMFIX && e.cont.includes(CIRCUMFIX);
        const needs = NEEDAFFIX && e.cont.includes(NEEDAFFIX);
        if (!needs && !circ) emit(w);
        if (r.cross) applyPrefixes(w, pfxFlags.filter((f) => aff.rules.get(f).cross), circ);
        for (const cf of e.cont) {
          const r2 = aff.rules.get(cf);
          if (!r2) continue;
          if (r2.type === 'SFX') {
            for (const e2 of r2.entries) {
              const w2 = applyRule(w, r2, e2);
              if (!w2) continue;
              if (!(NEEDAFFIX && e2.cont.includes(NEEDAFFIX))) emit(w2);
              if (r.cross && r2.cross) applyPrefixes(w2, pfxFlags.filter((f) => aff.rules.get(f).cross), false);
            }
          } else if (r.cross) {
            applyPrefixes(w, [cf], circ);
          }
        }
      }
    }
    // prefissi sul tema
    for (const pf of pfxFlags) {
      const r = aff.rules.get(pf);
      for (const e of r.entries) {
        if (CIRCUMFIX && e.cont.includes(CIRCUMFIX)) continue;
        const w = applyRule(stem, r, e);
        if (!w) continue;
        if (!(NEEDAFFIX && e.cont.includes(NEEDAFFIX))) emit(w);
        for (const cf of e.cont) {
          const r2 = aff.rules.get(cf);
          if (!r2 || r2.type !== 'SFX') continue;
          for (const e2 of r2.entries) {
            const w2 = applyRule(w, r2, e2);
            if (w2) emit(w2);
          }
        }
      }
    }
  }
}

// ---------------------------------------------------------------- build
const HAS_VOWEL = /[aeiouyäöü]/;

function finalize(lang, rawWords) {
  const set = new Set();
  for (const w of rawWords) {
    const n = normalizeWord(lang, w);
    // senza vocali = quasi sempre sigle/abbreviazioni
    if (n && n.length >= MIN_LEN && n.length <= MAX_LEN && HAS_VOWEL.test(n)) set.add(n);
  }
  return [...set].sort();
}

function writeList(outDir, lang, words) {
  fs.mkdirSync(outDir, { recursive: true });
  // latin1: ogni lettera (anche ñ ä ö ü) occupa un byte, il server la carica così com'è
  const buf = zlib.gzipSync(Buffer.from(words.join('\n'), 'latin1'), { level: 9 });
  fs.writeFileSync(path.join(outDir, `${lang}.txt.gz`), buf);
  console.log(`${lang}: ${words.length} parole, ${(buf.length / 1024 / 1024).toFixed(2)} MB`);
}

function readText(file, encoding) {
  const buf = fs.readFileSync(file);
  return encoding === 'latin1' ? buf.toString('latin1') : buf.toString('utf8');
}

function main() {
  const src = process.argv[2];
  if (!src) {
    console.error('Uso: node tools/build-dictionaries.js <cartella-sorgenti>');
    process.exit(1);
  }
  const outDir = path.join(__dirname, '..', 'data', 'words');
  const only = process.argv[3] ? process.argv[3].split(',') : null;

  const hunspell = [
    { lang: 'it', base: 'it_IT' },
    { lang: 'es', base: 'es_ES' },
    { lang: 'fr', base: 'fr' },
    { lang: 'de', base: 'de', keepCapitalized: true },
  ];
  for (const h of hunspell) {
    if (only && !only.includes(h.lang)) continue;
    const affFile = path.join(src, h.base + '.aff');
    if (!fs.existsSync(affFile)) { console.warn(`salto ${h.lang}: manca ${affFile}`); continue; }
    const affRaw = fs.readFileSync(affFile);
    const enc = /^SET\s+ISO8859-1/m.test(affRaw.toString('latin1')) ? 'latin1' : 'utf8';
    const aff = parseAff(enc === 'latin1' ? affRaw.toString('latin1') : affRaw.toString('utf8'));
    const out = [];
    expandHunspell(readText(path.join(src, h.base + '.dic'), enc), aff, out, h);
    writeList(outDir, h.lang, finalize(h.lang, out));
  }
  const en = path.join(src, 'enable1.txt');
  if ((!only || only.includes('en')) && fs.existsSync(en)) {
    writeList(outDir, 'en', finalize('en', fs.readFileSync(en, 'utf8').split(/\r?\n/)));
  }
}

if (require.main === module) main();
module.exports = { parseAff, expandHunspell };
