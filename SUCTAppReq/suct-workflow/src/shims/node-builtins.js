// Lightweight browser shims for the 4 Node built-ins referenced by bpmn-engine.
// EventEmitter MUST be an ES5 constructor function so libraries using
// `EventEmitter.call(this)` (like bpmn-engine / smqp) work without throwing.

if (typeof globalThis.Buffer === 'undefined') {
  globalThis.Buffer = {
    isBuffer: () => false,
    from: (input) => new TextEncoder().encode(String(input ?? '')),
  };
}

export function EventEmitter() {
  if (!(this instanceof EventEmitter)) return new EventEmitter();
  this._events = new Map();
  this._maxListeners = 10;
}

EventEmitter.prototype.setMaxListeners = function setMaxListeners(n) {
  this._maxListeners = n;
  return this;
};

EventEmitter.prototype.on = function on(event, fn) {
  if (!this._events) this._events = new Map();
  if (!this._events.has(event)) this._events.set(event, []);
  this._events.get(event).push(fn);
  return this;
};

EventEmitter.prototype.addListener = EventEmitter.prototype.on;

EventEmitter.prototype.once = function once(event, fn) {
  const self = this;
  function wrapper(...args) {
    self.off(event, wrapper);
    fn.apply(this, args);
  }
  wrapper._original = fn;
  return this.on(event, wrapper);
};

EventEmitter.prototype.off = function off(event, fn) {
  if (!this._events) return this;
  const list = this._events.get(event);
  if (!list) return this;
  this._events.set(
    event,
    list.filter((item) => item !== fn && item._original !== fn)
  );
  return this;
};

EventEmitter.prototype.removeListener = EventEmitter.prototype.off;

EventEmitter.prototype.removeAllListeners = function removeAllListeners(event) {
  if (!this._events) return this;
  if (event) this._events.delete(event);
  else this._events.clear();
  return this;
};

EventEmitter.prototype.listenerCount = function listenerCount(event) {
  if (!this._events) return 0;
  return (this._events.get(event) || []).length;
};

EventEmitter.prototype.listeners = function listeners(event) {
  if (!this._events) return [];
  return [...(this._events.get(event) || [])];
};

EventEmitter.prototype.emit = function emit(event, ...args) {
  if (!this._events) return false;
  const list = this._events.get(event);
  if (!list || list.length === 0) return false;
  for (const fn of [...list]) {
    fn.apply(this, args);
  }
  return true;
};

export function createRequire() {
  return (id) => {
    if (String(id).endsWith('package.json')) return { version: '26.0.6' };
    return {};
  };
}

export function fileURLToPath(url) {
  return String(url);
}

export function Script(code) {
  this._code = code;
}

Script.prototype.runInNewContext = function runInNewContext(context = {}) {
  const keys = Object.keys(context);
  const values = keys.map((k) => context[k]);
  const fn = new Function(...keys, `return (${this._code});`);
  return fn(...values);
};

export default { EventEmitter, createRequire, fileURLToPath, Script };
