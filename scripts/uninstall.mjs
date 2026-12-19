process.argv.splice(2,0,'uninstall');
await import('./install.mjs');
