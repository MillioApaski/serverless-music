import { z } from 'zod';
import { AppError } from '../../../packages/core/src/index';

export const changeSchema = z.object({
  owner: z.string().length(64),
  base: z.number().int().nonnegative(),
  operation: z.uuid(),
  // Base64 gzip; opaque user data, not redistributed or executed on the Worker.
  snapshot: z.string().min(4).max(990000).regex(/^[A-Za-z0-9+/]+=*$/),
}).strict();
export type Change = z.infer<typeof changeSchema>;
export interface Revision { revision: number; operation: string; snapshot: string; updated: number }
export async function library(db:D1Database, owner:string, change?:Change){
  if(change){
    if(owner!==change.owner) throw new AppError('IDENTITY_CHANGED','当前账号已切换，请刷新',403);
    const {base,operation,snapshot}=change;
    // Compare and swap in a single statement. Replaying an accepted operation is a no-op.
    const now=Date.now();
    const result=base===0
      ? await db.prepare('INSERT OR IGNORE INTO music_libraries(owner, revision, operation, snapshot, updated) VALUES (?,1,?,?,?)').bind(owner,operation,snapshot,now).run()
      : await db.prepare('UPDATE music_libraries SET revision=revision+1, operation=?, snapshot=?, updated=? WHERE owner=? AND revision=? AND operation<>?').bind(operation,snapshot,now,owner,base,operation).run();
    if(result.meta.changes===1) return {revision:base+1,operation,updated:now,owner};
  }
  const row=await db.prepare('SELECT revision,operation,snapshot,updated FROM music_libraries WHERE owner=?').bind(owner).first<Revision>();
  if(change && (row?.operation!==change.operation||row.snapshot!==change.snapshot)) throw new AppError('REVISION_CONFLICT','另一台设备已更新资料库',409);
  return {owner,...(row??{revision:0})};
}
