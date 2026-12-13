// SPDX-License-Identifier: GPL-3.0-only
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createFloatingControls } from '../lib/floating-controls';

function stubDesktop(coarse = false) {
  vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('pointer:coarse') ? coarse : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  })));
}

afterEach(() => {
  document.body.innerHTML = '';
  document.documentElement.querySelectorAll('[data-bl-owned]').forEach(el => el.remove());
  vi.unstubAllGlobals();
});

describe('floating controls context menu', () => {
  it('keeps #text-toggle as the first button in shadowRoot', () => {
    stubDesktop(false);
    const controls = createFloatingControls();
    expect(controls.root.querySelector('button')?.id).toBe('text-toggle');
    controls.destroy();
  });

  it('opens menu on desktop right-click on panel and temporarily hides/restores host', () => {
    stubDesktop(false);
    const controls = createFloatingControls();
    const panel = controls.root.querySelector<HTMLElement>('#controls-panel')!;
    const menu = controls.root.querySelector<HTMLElement>('#controls-menu')!;
    const hideBtn = controls.root.querySelector<HTMLButtonElement>('#controls-hide')!;

    expect(menu.hidden).toBe(true);
    expect(controls.isHidden()).toBe(false);

    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 });
    panel.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(menu.hidden).toBe(false);

    hideBtn.click();
    expect(controls.isHidden()).toBe(true);
    expect(controls.host.hidden).toBe(true);
    expect(controls.host.style.display).toBe('none');
    expect(menu.hidden).toBe(true);

    controls.show();
    expect(controls.isHidden()).toBe(false);
    expect(controls.host.hidden).toBe(false);
    expect(controls.host.style.display).toBe('');
    controls.destroy();
  });

  it('opens menu on collapsed launcher right-click as well', () => {
    stubDesktop(false);
    const controls = createFloatingControls();
    controls.root.querySelector<HTMLButtonElement>('#controls-collapse')!.click();
    const launcher = controls.root.querySelector<HTMLButtonElement>('#controls-expand')!;
    const menu = controls.root.querySelector<HTMLElement>('#controls-menu')!;
    expect(launcher.hidden).toBe(false);

    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 200 });
    launcher.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(menu.hidden).toBe(false);
    controls.destroy();
  });

  it('closes only the menu on Escape without collapsing the panel, and closes on outside pointerdown', () => {
    stubDesktop(false);
    const controls = createFloatingControls();
    const panel = controls.root.querySelector<HTMLElement>('#controls-panel')!;
    const menu = controls.root.querySelector<HTMLElement>('#controls-menu')!;
    const hideBtn = controls.root.querySelector<HTMLButtonElement>('#controls-hide')!;

    panel.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 }));
    expect(menu.hidden).toBe(false);

    hideBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(menu.hidden).toBe(true);
    expect(panel.hidden).toBe(false);

    panel.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 }));
    expect(menu.hidden).toBe(false);
    window.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(menu.hidden).toBe(true);
    controls.destroy();
  });

  it('does not intercept contextmenu on coarse/touch pointers', () => {
    stubDesktop(true);
    const controls = createFloatingControls();
    const launcher = controls.root.querySelector<HTMLButtonElement>('#controls-expand')!;
    const menu = controls.root.querySelector<HTMLElement>('#controls-menu')!;

    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 });
    launcher.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(menu.hidden).toBe(true);
    controls.destroy();
  });

  it('offers both hiding actions and image picking on touch without a long press',()=>{
    stubDesktop(true);
    const controls=createFloatingControls();
    const get=(id:string)=>controls.root.querySelector<HTMLButtonElement>('#'+id)!;
    get('controls-expand').click();
    get('controls-more').click();
    expect(get('controls-menu').hidden).toBe(false);
    expect(controls.excludeButton.textContent).toContain('在此网站不再显示');
    get('controls-hide').click();
    expect(controls.isHidden()).toBe(true);
    controls.show();
    controls.pickButton.click();
    expect(get('controls-panel').hidden).toBe(true);
    controls.destroy();
  });

  it.each([false,true])('keeps the corner on first and repeated toggles, coarse pointer = %s',coarse=>{
    stubDesktop(coarse);
    const controls=createFloatingControls();
    const expand=controls.root.querySelector<HTMLButtonElement>('#controls-expand')!;
    const collapse=controls.root.querySelector<HTMLButtonElement>('#controls-collapse')!;
    const host=controls.host;
    vi.spyOn(host,'getBoundingClientRect').mockImplementation(()=>new DOMRect(
      parseFloat(host.style.left),parseFloat(host.style.top),expand.hidden?403.5:48,expand.hidden?62.5:48
    ));
    controls.show();
    const corner=()=>{const r=host.getBoundingClientRect();return [Math.round(r.right),Math.round(r.bottom)];};
    const initial=corner();
    expect(initial).toEqual([innerWidth-20,coarse?Math.round(innerHeight*.6+48):innerHeight-20]);
    for(let i=0;i<3;i++){
      (coarse?expand:collapse).click();
      expect(corner()).toEqual(initial);
      (coarse?collapse:expand).click();
      expect(corner()).toEqual(initial);
    }
    controls.destroy();
  });
});
