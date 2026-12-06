import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../../../../../db/schema';

export async function GET(){const base={mode:process.env.NEXT_PUBLIC_DEMO==='1'?'demo':'live',chainId:Number(process.env.NEXT_PUBLIC_CHAIN_ID??56)};if(base.mode==='demo')return Response.json({...base,lastIndexedBlock:null},{headers:{'Cache-Control':'no-store'}});const url=process.env.DATABASE_URL;if(!url)return Response.json({...base,lastIndexedBlock:null,error:'database-not-configured'},{status:503,headers:{'Cache-Control':'no-store'}});const sql=postgres(url,{max:1});try{const db=drizzle(sql,{schema});const rows=await db.select().from(schema.indexerState).where(eq(schema.indexerState.key,'lastProcessedBlock')).limit(1);return Response.json({...base,lastIndexedBlock:rows[0]?Number(rows[0].value):null},{headers:{'Cache-Control':'no-store'}})}catch{return Response.json({...base,lastIndexedBlock:null,error:'database-unavailable'},{status:503,headers:{'Cache-Control':'no-store'}})}finally{await sql.end()}}
