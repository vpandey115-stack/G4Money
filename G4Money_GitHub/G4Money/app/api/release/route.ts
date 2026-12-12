import {productPolicy} from '../../../lib/product-policy';
export const dynamic='force-dynamic';
export function GET(){return Response.json(productPolicy,{headers:{'Cache-Control':'no-store'}});}
