import {getStore} from '@netlify/blobs';
import {relay} from '../lib/growth-relay.mjs';
// Lazy acquisition: auth errors are independent from storage configuration.
const storage={get:(...args)=>getStore({name:'growth-private-relay-v1',consistency:'strong'}).get(...args),setJSON:(...args)=>getStore({name:'growth-private-relay-v1',consistency:'strong'}).setJSON(...args)};
export default req=>relay(req,{store:storage});
