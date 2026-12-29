const crypto = require('node:crypto')
const {aad} = require('./protocol')
const decode = s => Buffer.from(s,'base64')
module.exports = function open(record,key) {
 const dek = crypto.privateDecrypt({key,oaepHash:'sha256'},decode(record.encryptedDEK))
 try {
  const decipher = crypto.createDecipheriv('aes-256-gcm',dek,decode(record.iv))
  decipher.setAAD(aad(record))
  decipher.setAuthTag(decode(record.authTag))
  return JSON.parse(Buffer.concat([decipher.update(decode(record.encryptedData)),decipher.final()]))
 } finally { dek.fill(0) }
}
