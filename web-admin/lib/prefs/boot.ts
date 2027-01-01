/**
 * Runs in <head> before the first paint, so nobody sees the wrong theme or letter size flash by. Keep it in step with
 * `applyPreferences`; tests/components/preferences.test.tsx compares the two.
 */
export const PREFS_BOOT = `(function(){try{var p=JSON.parse(localStorage.getItem('sh-prefs')||'{}'),r=document.documentElement,f={small:.9,normal:1,large:1.15,xl:1.3,xxl:1.45}[p.font],t=p.theme;if(t==='system')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';if(t)r.setAttribute('data-theme',t);if(f)r.style.fontSize=f*100+'%';if(p.motion)r.setAttribute('data-motion',p.motion);if(p.vision)r.setAttribute('data-vision',p.vision);if(p.preset)r.setAttribute('data-preset',p.preset);if(p.labels)r.setAttribute('data-labels','');if(p.simple)r.setAttribute('data-simple','')}catch(e){}})()`;
