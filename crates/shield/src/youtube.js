// SPDX-FileCopyrightText: The Tarn contributors
// SPDX-License-Identifier: GPL-3.0-or-later

(() => {
  'use strict';
  const host = location.hostname;
  const sites = ['youtube.com', 'youtube-nocookie.com', 'youtubekids.com'];
  let matched = false;
  for (let i = 0; i < sites.length; i++) {
    if (host === sites[i] || (host.length > sites[i].length && host.endsWith('.' + sites[i]))) matched = true;
  }
  if (!matched || host === 'accounts.youtube.com') return;

  const KEYS = __TARN_KEYS__;
  // Captured before any page script runs; the hooks below use nothing else.
  const apply = Reflect.apply;
  const defineProperty = Object.defineProperty;
  const descriptor = Object.getOwnPropertyDescriptor;
  const hasOwn = Object.prototype.hasOwnProperty;
  const isArray = Array.isArray;
  const parseJson = JSON.parse;
  const then = Promise.prototype.then;
  const responseJson = Response.prototype.json;
  const xhrResponse = descriptor(XMLHttpRequest.prototype, 'response');
  const xhrResponseType = descriptor(XMLHttpRequest.prototype, 'responseType').get;

  const own = (o, k) => apply(hasOwn, o, [k]);
  const isObject = v => typeof v === 'object' && v !== null;
  const strip = o => {
    if (!isObject(o)) return;
    for (let i = 0; i < KEYS.length; i++) if (own(o, KEYS[i])) delete o[KEYS[i]];
  };
  const isAd = entry => {
    try {
      return !!entry.command.reelWatchEndpoint.adClientParams.isAd;
    } catch (e) {
      return false;
    }
  };
  const prune = v => {
    try {
      if (!isObject(v)) return;
      if (isArray(v)) {
        for (let i = 0; i < v.length && i < 16; i++) {
          strip(v[i]);
          if (isObject(v[i]) && own(v[i], 'playerResponse')) strip(v[i].playerResponse);
        }
        return;
      }
      strip(v);
      if (own(v, 'playerResponse')) strip(v.playerResponse);
      if (own(v, 'entries') && isArray(v.entries)) {
        const kept = [];
        for (let i = 0; i < v.entries.length; i++) if (!isAd(v.entries[i])) kept[kept.length] = v.entries[i];
        v.entries = kept;
      }
    } catch (e) {}
  };

  for (const name of ['ytInitialPlayerResponse', 'playerResponse']) {
    let value;
    try {
      defineProperty(window, name, {
        configurable: true,
        get: () => value,
        set: v => {
          prune(v);
          value = v;
        },
      });
    } catch (e) {}
  }

  JSON.parse = function parse(text, reviver) {
    const value = apply(parseJson, this, arguments);
    prune(value);
    return value;
  };
  Response.prototype.json = function json() {
    return apply(then, apply(responseJson, this, arguments), [value => {
      prune(value);
      return value;
    }]);
  };
  defineProperty(XMLHttpRequest.prototype, 'response', {
    configurable: xhrResponse.configurable,
    enumerable: xhrResponse.enumerable,
    get: function response() {
      const value = apply(xhrResponse.get, this, []);
      if (apply(xhrResponseType, this, []) === 'json') prune(value);
      return value;
    },
  });

  const dismissEnforcement = () => {
    try {
      const messages = document.querySelectorAll('ytd-enforcement-message-view-model');
      let dismissed = false;
      for (let i = 0; i < messages.length; i++) {
        const dialog = messages[i].closest('tp-yt-paper-dialog');
        if (!dialog) continue;
        if (typeof dialog.close === 'function') {
          dialog.close();
        }
        if (dialog.hasAttribute('opened')) {
          dialog.removeAttribute('opened');
        }
        dialog.style.display = 'none';
        dismissed = true;
      }
      if (dismissed) {
        const backdrops = document.querySelectorAll('tp-yt-iron-overlay-backdrop[opened]');
        for (let i = 0; i < backdrops.length; i++) {
          backdrops[i].removeAttribute('opened');
          backdrops[i].style.display = 'none';
        }
      }
    } catch (e) {}
  };

  const watchEnforcement = () => {
    try {
      if (!document.documentElement) return;
      dismissEnforcement();
      new MutationObserver(dismissEnforcement).observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['opened'],
      });
    } catch (e) {}
  };

  if (document.documentElement) {
    watchEnforcement();
  } else {
    document.addEventListener('DOMContentLoaded', watchEnforcement, { once: true });
  }
})();
