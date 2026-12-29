/** @type {import('next').NextConfig} */
const config={
  agentRules:false,
  poweredByHeader:false,
  devIndicators:false,
  logging:{incomingRequests:false},
  serverExternalPackages:['@prisma/client','web-push','ioredis','qrcode','pdf-lib'],
  experimental:{cpus:2,agentUpgrade:false},
  async rewrites(){return [{source:'/',destination:'/motiva.html'},{source:'/workshop',destination:'/motiva.html'}]},
  async headers(){return [
    {source:'/:path*',headers:[
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'Permissions-Policy',value:'camera=(self), geolocation=(self), microphone=()'},
      {key:'Cross-Origin-Opener-Policy',value:'same-origin-allow-popups'},
      {key:'Content-Security-Policy',value:"frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'"},
      {key:'X-Frame-Options',value:'DENY'}
    ]},
    {source:'/sw.js',headers:[{key:'Cache-Control',value:'no-cache'}]}
  ]}
}
export default config
