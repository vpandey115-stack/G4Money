import {registrationRegion} from '../../../../lib/registration-region';
export const dynamic='force-dynamic';
export function GET(req:Request){return Response.json(registrationRegion(req),{headers:{'Cache-Control':'private, no-store'}});}
