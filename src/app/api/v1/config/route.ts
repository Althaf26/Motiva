import { route } from '@/lib/api'
export const GET=route({public:true},()=>({googleClientId:process.env.GOOGLE_CLIENT_ID||'',vapidPublicKey:process.env.VAPID_PUBLIC_KEY||''}))
