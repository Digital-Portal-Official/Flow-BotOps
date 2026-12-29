const {chromium} = require('playwright-core')
const {verify,origin} = require('./protocol')
const http = require('node:http')
async function run() {
 let input = ''
 for await (const chunk of process.stdin) input += chunk
 const {bot,credential,pem,passphrase,verificationKey,version} = JSON.parse(input)
 verify(bot,verificationKey)
 if (bot.version !== version || bot.tenantId !== credential.tenantId || credential.portalOrigin !== origin) throw Error()
 const portal = http.createServer((req,res)=>{
  res.setHeader('Content-Security-Policy',"default-src 'none'; form-action 'self'")
  res.setHeader('Content-Type','text/html')
  if(req.url==='/' && req.method==='GET') return res.end('<form method="post" action="/session"><input name="user" required><input type="password" name="pass" required><button>Enter</button></form>')
  if(req.url==='/session' && req.method==='POST'){
   let body=''
   req.on('data',x=>body+=x)
   req.on('end',()=>{
    const data=new URLSearchParams(body)
    res.end(data.get('user') && data.get('pass') ? '<main>Accepted</main><output>Ready</output>' : 'Denied')
   })
  } else res.writeHead(404).end()
 })
 await new Promise(resolve=>portal.listen(8765,'127.0.0.1',resolve))
 const browser = await chromium.launch({executablePath:'/usr/bin/chromium',args:['--disable-dev-shm-usage']})
 try {
  const page = await browser.newPage({serviceWorkers:'block',acceptDownloads:false})
  await page.route('**/*',route=>{
   const url = route.request().url()
   return [origin+'/',origin+'/session'].includes(url) ? route.continue() : route.abort()
  })
  await page.goto(origin)
  const key = require('node:crypto').createPrivateKey({key:pem,passphrase})
  const secret = require('./open')(credential,key)
  await page.fill('[name=user]',secret.username)
  await page.fill('[name=pass]',secret.password)
  await page.click('button')
  await page.getByText(bot.action==='login'?'Accepted':'Ready',{exact:true}).waitFor()
 } finally { await browser.close(); portal.close() }
}
run().then(()=>process.exit(0),()=>process.exit(1))
