/**
 * helpers.js — utilitas pengujian: D1 palsu generik berbasis Map.
 *
 * Mengimplementasikan subset API D1 (prepare/bind/first/all/run) untuk
 * tabel tasks, projects & materials — dipakai src/db.js, cukup untuk
 * menguji worker & pipeline tanpa Cloudflare.
 */

export function createFakeD1() {
  /** @type {Map<string, Record<string, any>>} */
  const tables = { tasks: new Map(), projects: new Map(), materials: new Map() }

  function tableOf(sql) {
    return sql.match(/(?:FROM|INTO|UPDATE) (tasks|projects|materials)/)?.[1] || null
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
        return { success: runMutation(sql, args) }
      },
    }
    return stmt
  }

  function runMutation(sql, args) {
    const table = tableOf(sql)
    const rows = tables[table]

    if (sql.startsWith('INSERT INTO')) {
      const cols = sql.match(/\(([^)]+)\)\s*VALUES/)[1].split(',').map((s) => s.trim())
      const row = {}
      cols.forEach((c, i) => {
        row[c] = args[i]
      })
      rows.set(row.id, row)
      return true
    }
    if (sql.startsWith('UPDATE')) {
      // "UPDATE t SET a = ?, b = ? WHERE id = ?"
      const sets = sql.match(/SET (.+) WHERE /)[1].split(', ').map((s) => s.split(' = ')[0])
      const id = args[args.length - 1]
      const row = rows.get(id)
      if (!row) return true
      sets.forEach((c, i) => {
        row[c] = args[i] !== undefined ? args[i] : row[c]
      })
      return true
    }
    if (sql.startsWith('DELETE FROM')) {
      if (sql.includes('WHERE project_id = ?')) {
        for (const [id, row] of rows) if (row.project_id === args[0]) rows.delete(id)
        return true
      }
      rows.delete(args[0])
      return true
    }
    throw new Error('SQL tidak dikenali: ' + sql)
  }

  function selectRows(sql, args) {
    const table = tableOf(sql)
    const rows = tables[table]
    let hasil = [...rows.values()]

    if (sql.includes('WHERE id = ?')) {
      const r = rows.get(args[0])
      return r ? [r] : []
    }
    if (sql.includes('WHERE project_id = ?')) {
      hasil = hasil.filter((r) => r.project_id === args[0])
    } else if (sql.includes('WHERE status = ?')) {
      hasil = hasil.filter((r) => r.status === args[0])
    }

    if (sql.includes('ORDER BY created_at DESC')) {
      hasil.sort((a, b) => b.created_at - a.created_at)
    } else if (sql.includes('ORDER BY created_at ASC')) {
      hasil.sort((a, b) => a.created_at - b.created_at)
    }

    if (sql.includes('LIMIT ?')) {
      hasil = hasil.slice(0, args[args.length - 1])
    }
    return hasil
  }

  return {
    prepare(sql) {
      return makeStmt(sql)
    },
    _tables: tables, // untuk inspeksi tes
    _rows: tables.tasks, // kompatibilitas dengan tes lama
  }
}

/** Env worker standar untuk pengujian (provider mock, mode terbuka). */
export function testEnv(over = {}) {
  return {
    DB: over.DB || createFakeD1(),
    AI_PROVIDER: 'mock',
    AI_BASE_URL: '',
    AI_API_KEY: '',
    AI_MODEL: '',
    ACCESS_TOKEN: '',
    ALLOW_REVIEWER_AI: '',
    ADMIN_EMAIL: '',
    ADMIN_PASSWORD: '',
    SESSION_SECRET: '',
    ...over,
  }
}

/** Env dengan login admin aktif (untuk uji auth). */
export function testEnvAdmin(over = {}) {
  return testEnv({
    ADMIN_EMAIL: 'admin@uji.id',
    ADMIN_PASSWORD: 'rahasia-uji',
    SESSION_SECRET: 'kunci-sesi-uji',
    ...over,
  })
}
