// node:zlib on the web page. Only the audit binder of the installed app compresses anything.
export const deflateSync = () => { throw new Error('This needs the installed app.'); };
