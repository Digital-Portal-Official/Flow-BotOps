const crypto = require('node:crypto')
const origin = 'http://127.0.0.1:8765'
const aad = c => Buffer.from(JSON.stringify([c.tenantId,String(c._id),c.portalOrigin,c.keyId]))
const signed = b => Buffer.from(JSON.stringify([b.tenantId,String(b._id),b.name,b.version,b.action,b.creator,b.reviewer,b.origin]))
function verify(b,key) {
 if (b.status !== 'approved' || b.creator === b.reviewer || b.origin !== origin ||
 !['login','check-status'].includes(b.action) ||
 !crypto.verify(null,signed(b),key,Buffer.from(b.signature,'base64'))) throw Error('Approval invalid')
}
module.exports = {origin,aad,signed,verify}
