// Lo mínimo para que un programa del paquete sea un servidor de herramientas (MCP) por la entrada y la
// salida, sin librerías. Lo usan los servidores propios de las conexiones. Slack tiene su copia, más antigua.
//
//   servir({ nombre, herramientas, instrucciones, ocultar })
//   herramientas: { nombre: { descripcion, entrada, obligatorias, hacer(args) } }
//   ocultar: textos que nunca deben salir en un mensaje de error (las llaves).
export function servir({ nombre, version = '0.1.0', herramientas, instrucciones, ocultar = [] }) {
  const limpiar = (t) => ocultar.filter((s) => s && s.length > 6).reduce((acc, s) => acc.split(s).join('***'), String(t));
  const responder = (id, result, error) => process.stdout.write(JSON.stringify(error ? { jsonrpc: '2.0', id, error } : { jsonrpc: '2.0', id, result }) + '\n');
  async function atender(m) {
    if (m.id === undefined) return; // un aviso: no se responde
    if (m.method === 'initialize') return responder(m.id, { protocolVersion: (m.params && m.params.protocolVersion) || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: nombre, version }, ...(instrucciones ? { instructions: instrucciones } : {}) });
    if (m.method === 'ping') return responder(m.id, {});
    if (m.method === 'tools/list') return responder(m.id, { tools: Object.entries(herramientas).map(([name, h]) => ({ name, description: h.descripcion, inputSchema: { type: 'object', properties: h.entrada || {}, required: h.obligatorias || [] } })) });
    if (m.method === 'tools/call') {
      const h = herramientas[m.params && m.params.name];
      if (!h) return responder(m.id, null, { code: -32602, message: 'No existe esa herramienta.' });
      try {
        const r = await h.hacer((m.params && m.params.arguments) || {});
        return responder(m.id, { content: [{ type: 'text', text: typeof r === 'string' ? r : JSON.stringify(r, null, 1) }] });
      } catch (e) {
        return responder(m.id, { content: [{ type: 'text', text: limpiar(e.message || e) }], isError: true });
      }
    }
    responder(m.id, null, { code: -32601, message: 'Método desconocido: ' + m.method });
  }
  let resto = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => {
    resto += d;
    let i;
    while ((i = resto.indexOf('\n')) >= 0) {
      const linea = resto.slice(0, i).trim();
      resto = resto.slice(i + 1);
      if (!linea) continue;
      let m;
      try { m = JSON.parse(linea); } catch { continue; } // línea que no es un mensaje
      atender(m);
    }
  });
  process.stdin.on('end', () => process.exit(0));
}
