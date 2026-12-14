/**
 * helpers.js — utilitas pengujian: D1 palsu berbasis Map.
 *
 * Mengimplementasikan subset API D1 (prepare/bind/first/all/run) yang
 * dipakai src/db.js — cukup untuk menguji worker tanpa Cloudflare.
 */

export function createFakeD1() {
  /** @type {Map<string, Record<string, any>>} */
  const rows = new Map()

  function insertRow(args) {
    const [id, title, brief, role, mode, status, sourceTaskId, result, createdAt, updatedAt] = args
    rows.set(id, {
      id, title, brief, role, mode, status,
      source_task_id: sourceTaskId,
      result, created_at: createdAt, updated_at: updatedAt,
    })
  }

  function parseUpdateSets(sql) {
    // "UPDATE tasks SET status = ?, result = ?, updated_at = ? WHERE id = ?"
    const setPart = sql.match(/SET (.+) WHERE /)?.[1] || ''
    return setPart.split(', ').map((s) => s.split(' = ')[0])
  }

  function makeStmt(sql) {
    let args = []
    const stmt = {
      bind(...a) {
        args = a
        return stmt
      },
      async first() {
        return selectRows(sql, args)[0] || null
      },
      async all() {
        return { results: selectRows(sql, args) }
      },
      async run() {
        if (sql.startsWith('INSERT INTO tasks')) {
          insertRow(args)
          return { success: true }
        }
        if (sql.startsWith('UPDATE tasks')) {
          const cols = parseUpdateSets(sql)
          // argumen terakhir = id
          const id = args[args.length - 1]
          const row = rows.get(id)
          if (!row) return { success: true }
          const values = args.slice(0, -1)
          cols.forEach((c, i) => {
            row[c] = values[i] !== undefined ? values[i] : row[c]
          })
          return { success: true }
        }
        if (sql.startsWith('DELETE FROM tasks')) {
          rows.delete(args[0])
          return { success: true }
        }
        throw new Error('SQL tidak dikenali: ' + sql)
      },
    }
    return stmt
  }

  function selectRows(sql, args) {
    if (sql.includes('WHERE status = ?')) {
      return [...rows.values()]
        .filter((r) => r.status === args[0])
        .sort((a, b) => b.created_at - a.created_at)
        .slice(0, args[1])
    }
    if (sql.startsWith('SELECT * FROM tasks WHERE id = ?')) {
      const r = rows.get(args[0])
      return r ? [r] : []
    }
    // daftar terbaru
    return [...rows.values()].sort((a, b) => b.created_at - a.created_at).slice(0, args[0])
  }

  return {
    prepare(sql) {
      return makeStmt(sql)
    },
    _rows: rows, // untuk inspeksi tes
  }
}

/** Env worker standar untuk pengujian (provider mock, tanpa token). */
export function testEnv(over = {}) {
  return {
    DB: over.DB || createFakeD1(),
    AI_PROVIDER: 'mock',
    AI_BASE_URL: '',
    AI_API_KEY: '',
    AI_MODEL: '',
    ACCESS_TOKEN: '',
    ALLOW_REVIEWER_AI: '',
    ...over,
  }
}
