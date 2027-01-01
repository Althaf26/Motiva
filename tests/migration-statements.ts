import { readdirSync, readFileSync } from 'node:fs'

// Disposable schemas share the test database's extensions.
export function migrationStatements() {
  const root = 'prisma/migrations'
  return readdirSync(root, {withFileTypes: true})
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name).sort()
    .flatMap(name => readFileSync(root+'/'+name+'/migration.sql', 'utf8')
      .replace(/^--.*$/gm, '').match(/(?:\$\$[\s\S]*?\$\$|[^;$]|\$(?!\$))+/g)?.map(sql => sql.trim()) ?? [])
    .filter(sql => sql && !sql.startsWith('CREATE EXTENSION'))
}
