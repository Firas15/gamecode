import {outfit} from './outfits.js';

// Магазин и календарь используют тот же костюм, что и игра.
const image = new Image();
image.src = new URL('../assets/player/down.png', import.meta.url);
const ready = image.decode();
const previews = {galaxy: outfit('galaxy'), sweater: outfit('sweater')};

customElements.define('pixel-outfit-preview', class extends HTMLElement {
  async connectedCallback() {
    const skin = this.dataset.skin;
    if (!Object.hasOwn(previews, skin)) return;
    await ready;
    if (!this.isConnected || this.firstElementChild) return;
    const canvas = document.createElement('canvas');
    const w = canvas.width = image.width/4;
    const h = canvas.height = image.height;
    canvas.style.cssText = 'display:block;height:100%;width:100%;object-fit:contain;image-rendering:pixelated';
    const ctx = canvas.getContext('2d');
    this.replaceChildren(canvas);
    const draw = () => {
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(previews[skin](image,'down',performance.now()),0,0,w,h,0,0,w,h);
    };
    draw();
    if (skin === 'galaxy' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.timer = setInterval(draw,215);
    }
  }
  disconnectedCallback() {
    clearInterval(this.timer);
    this.timer = null;
    this.replaceChildren();
  }
});
