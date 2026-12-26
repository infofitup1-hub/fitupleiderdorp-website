import {getStore} from '@netlify/blobs';
import {feed} from '../lib/growth-dashboard-feed.mjs';

const blobs = () => getStore({name: 'growth-dashboard-feed-v1', consistency: 'strong'});
const store = {get: (...args) => blobs().get(...args), setJSON: (...args) => blobs().setJSON(...args)};
export default req => feed(req, {store});
