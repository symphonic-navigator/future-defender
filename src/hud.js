// DOM HUD: score, lives, level, altimeter, pickup chips, banners and overlays.
import { CONFIG } from './config.js';
import { createReticle } from './reticle.js';

const pad = (n, len) => String(Math.max(0, Math.floor(n))).padStart(len, '0');
const SHIP_SVG = '<svg viewBox="0 0 24 20"><path d="M12 0 L15 11 L24 17 L14 16 L12 20 L10 16 L0 17 L9 11 Z" fill="#cfe6ff"/></svg>';
const WEAPON_NAMES = { spread: 'SPREAD', rapid: 'RAPID' };

export function createHud(root = document) {
  const $ = (id) => root.getElementById(id);
  const el = {
    hud: $('hud'), score: $('score'), hi: $('hiscore'), lives: $('lives'), level: $('level'),
    marker: $('alt-marker'), segs: Array.from(root.querySelectorAll('#altimeter .seg')),
    chipWeapon: $('chip-weapon'), weaponName: $('weapon-name'), weaponBar: $('weapon-bar'), chipShield: $('chip-shield'), leak: $('leak'), horizon: $('horizon'), shieldBar: root.querySelector('#chip-shield .bar i'), shieldName: root.querySelector('#chip-shield .name'),
    banner: $('banner'), pause: $('pause'), gameover: $('gameover'), titleUi: $('title-ui'), titleHi: $('title-hi'),
    goScore: $('go-score'), goHi: $('go-hi'), goLevel: $('go-level'), goNew: $('go-new'), goContinue: $('go-continue'),
    scanlines: $('scanlines'), tint: $('tint'), interlude: $('interlude'), chain: $('chain'), burner: $('burner'), brakeChip: $('chip-brake'), brakeBar: $('brake-bar'), cheat: $('cheat'), pickupBox: $('pickup'),
  };
  const last = { score: -1, hi: -1, lives: -1, level: -1, band: -1, weapon: '', weaponKept: null, shieldHp: -1, shieldLevel: -1, interlude: undefined, chain: -1, burning: null, cap: -1, braking: null, cheated: null };
  const maxY = CONFIG.bands * CONFIG.bandHeight;
  let tint = 0;
  const reticle = el.hud ? createReticle(el.hud) : null;

  return {
    show(on) { el.hud.style.display = on ? 'block' : 'none'; el.scanlines.style.opacity = on ? '1' : '0'; },

    /** @param s {{score,highScore,lives,level,band,y,weapon,weaponRemaining,shieldHp,shieldLevel}} */
    update(s) {
      if (reticle && s.reticle) { reticle.place(s.reticle.x, s.reticle.y); reticle.update({ ...s.reticle, band: s.band, y: s.y, chain: s.chain ?? 0, cap: s.cap ?? 1, braking: s.braking, shieldLevel: s.shieldLevel }); }
      if (s.score !== last.score) { el.score.textContent = pad(s.score, 7); last.score = s.score; }
      if (s.highScore !== last.hi) { el.hi.textContent = pad(s.highScore, 7); last.hi = s.highScore; }
      if (s.lives !== last.lives) { el.lives.innerHTML = SHIP_SVG.repeat(Math.max(0, s.lives)); last.lives = s.lives; }
      if (s.level !== last.level) {
        el.level.textContent = pad(s.level + 1, 2);
        if (last.level >= 0 && s.level > last.level) { el.level.classList.remove('pop'); void el.level.offsetWidth; el.level.classList.add('pop'); }   // level up: the number jumps out
        last.level = s.level;
      }
      if (s.band !== last.band) { el.segs.forEach((seg, i) => seg.classList.toggle('on', i === s.band)); last.band = s.band; }
      el.marker.style.bottom = `${Math.max(0, Math.min(100, (s.y / maxY) * 100)).toFixed(1)}%`;
      if (s.weapon !== last.weapon) {
        el.chipWeapon.classList.toggle('on', s.weapon !== 'none');
        if (s.weapon !== 'none') el.weaponName.textContent = WEAPON_NAMES[s.weapon] ?? s.weapon.toUpperCase();
        last.weapon = s.weapon;
      }
      if (s.weaponKept !== last.weaponKept) { el.chipWeapon.classList.toggle('kept', !!s.weaponKept); last.weaponKept = s.weaponKept; }
      if (s.weapon !== 'none') el.weaponBar.style.transform = `scaleX(${s.weaponKept ? 1 : Math.max(0, s.weaponRemaining / CONFIG.pickupSeconds).toFixed(3)})`;
      if (el.chain && s.chain !== last.chain) {
        el.chain.textContent = s.chain > 0 ? `CHAIN \u00D7${s.chain}  ${'\u25C6'.repeat(s.chain % CONFIG.chainLength)}${'\u25C7'.repeat(CONFIG.chainLength - (s.chain % CONFIG.chainLength))}` : '';
        el.chain.classList.toggle('on', s.chain > 0);
        last.chain = s.chain;
      }
      if (el.brakeChip) {
        el.brakeChip.classList.add('on');
        const cap = Math.round((s.cap ?? 1) * 100) / 100;
        if (cap !== last.cap) { el.brakeBar.style.transform = `scaleX(${cap.toFixed(2)})`; el.brakeChip.classList.toggle('low', cap < CONFIG.brake.minCharge); last.cap = cap; }
        if (s.braking !== last.braking) { el.brakeChip.classList.toggle('active', !!s.braking); last.braking = s.braking; }
      }
      if (el.cheat && s.cheated !== last.cheated) { el.cheat.classList.toggle('on', !!s.cheated); last.cheated = s.cheated; }
      const burning = (s.burn ?? 0) > 0.05;
      if (el.burner && burning !== last.burning) { el.burner.classList.toggle('on', burning); last.burning = burning; }
      if (el.interlude && s.interlude !== last.interlude) {
        el.interlude.textContent = s.interlude ?? '';
        el.interlude.classList.toggle('on', !!s.interlude);
        last.interlude = s.interlude;
      }
      if (s.shieldHp !== last.shieldHp) {
        el.chipShield.classList.add('on');
        el.chipShield.classList.toggle('empty', s.shieldHp <= 0);
        el.shieldName.textContent = `SHIELD ${'▮'.repeat(Math.max(0, s.shieldHp))}${'▯'.repeat(Math.max(0, CONFIG.shieldMax - s.shieldHp))}`;
        last.shieldHp = s.shieldHp;
      }
      const lvl = Math.round(s.shieldLevel * 200) / 200;
      if (lvl !== last.shieldLevel) { el.shieldBar.style.transform = `scaleX(${lvl.toFixed(3)})`; last.shieldLevel = lvl; }
    },

    /** An enemy got past: a red flash on the horizon and the points lost under the score. */
    leak(points) {
      for (const e of [el.horizon, el.leak]) { if (!e) continue; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
      if (el.leak) el.leak.textContent = points > 0 ? `\u2212${points}` : 'MISSED';
    },

    /** Level-up style pop on the pickup chips and a golden edge glow. */
    powerUp(kind) {
      const chip = kind === 'shield' ? el.chipShield : el.chipWeapon;
      for (const e of [chip, el.tint]) { if (!e) continue; e.classList.remove('pop'); void e.offsetWidth; }
      if (chip) chip.classList.add('pop');
      reticle?.pop(kind);
      if (el.tint) { el.tint.classList.add('gold'); el.tint.style.opacity = '0.9'; tint = 0.9; setTimeout(() => el.tint.classList.remove('gold'), 700); }
    },

    /** Big chrome text across the screen for a moment. */
    banner(text) {
      el.banner.textContent = text;
      el.banner.classList.remove('show');
      void el.banner.offsetWidth;   // restart the CSS animation
      el.banner.classList.add('show');
    },

    /** Red edge tint when the ship is hit; decays in tick(). */
    hurt() { tint = 1; },
    tick(dt) { if (tint > 0) { tint = Math.max(0, tint - dt * 1.6); el.tint.style.opacity = tint.toFixed(3); } },

    showPause(on) { el.pause.classList.toggle('show', on); this.askQuit(false); },
    /** The question before a run is ended from the pause menu. */
    askQuit(on) { $('pause-help').classList.toggle('hide', on); $('quit-ask').classList.toggle('show', on); },
    resetLevel() { last.level = -1; },
    showTitle(on, highScore = 0) { el.titleUi.classList.toggle('show', on); if (on) el.titleHi.textContent = pad(highScore, 7); },
    showGameOver(info) {
      el.gameover.classList.toggle('show', !!info);
      if (!info) return;
      el.goScore.textContent = pad(info.score, 7);
      el.goHi.textContent = pad(info.highScore, 7);
      el.goLevel.textContent = pad(info.level + 1, 2);
      el.goNew.classList.toggle('show', !!info.isNew);
      el.goContinue.style.visibility = 'hidden';
    },
    allowContinue() { el.goContinue.style.visibility = 'visible'; },
    hide() { el.hud.style.display = 'none'; el.scanlines.style.opacity = '0'; },
  };
}
