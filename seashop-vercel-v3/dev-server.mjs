import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const args=process.argv.slice(2);
const root=path.resolve('public');
const port=Number(args[args.indexOf('--port')+1])||3000;
const host=args.includes('--host')?args[args.indexOf('--host')+1]:'127.0.0.1';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'};
http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 if(url.pathname==='/api/player'){res.writeHead(200,{'Content-Type':'application/json'}).end('{"players":[]}');return;}
 fs.readFile(file,(e,data)=>{res.writeHead(e?404:200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(e?'Missing':data)});
}).listen(port,host,()=>console.log(`Local: http://${host}:${port}`));
