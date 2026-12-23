import {getStore} from '@netlify/blobs';
import {relay} from '../lib/growth-relay.mjs';
export default async req=>relay(req,{store:getStore({name:'growth-private-relay-v1',consistency:'strong'})});
