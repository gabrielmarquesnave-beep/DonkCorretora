/**
 * utils/logger.js — Logger estruturado simples
 */

function ts() {
  return new Date().toISOString();
}

function fmt(level, args) {
  const msg = args.map(a =>
    typeof a === 'object' ? JSON.stringify(a) : String(a)
  ).join(' ');
  return `[${ts()}] [${level}] ${msg}`;
}

module.exports = {
  info:  (...a) => console.log(fmt('INFO ', a)),
  warn:  (...a) => console.warn(fmt('WARN ', a)),
  error: (...a) => console.error(fmt('ERROR', a)),
  debug: (...a) => {
    if (process.env.LOG_LEVEL === 'debug') console.log(fmt('DEBUG', a));
  },
};
