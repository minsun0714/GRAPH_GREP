// Forward the familiar design-preview port to the running Next.js application.
import http from 'node:http'
import net from 'node:net'
const upstreamPort = Number(process.env.LANDING_UPSTREAM_PORT || 3000)
const server = http.createServer((req, res) => {
  if (req.url?.startsWith('/b.html')) {
    res.writeHead(302, { Location: '/' })
    res.end()
    return
  }
  const upstream = http.request(
    {
      hostname: '127.0.0.1',
      port: upstreamPort,
      path: req.url,
      method: req.method,
      headers: {
        ...req.headers,
        host: `localhost:${upstreamPort}`,
        ...(req.headers.origin === 'http://localhost:4173'
          ? { origin: `http://localhost:${upstreamPort}` }
          : {}),
      },
    },
    (response) => {
      const headers = { ...response.headers }
      if (headers.location)
        headers.location = headers.location.replace(
          `http://localhost:${upstreamPort}`,
          'http://localhost:4173'
        )
      res.writeHead(response.statusCode || 502, headers)
      response.pipe(res)
    }
  )
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502)
    res.end('Start the Next.js development server on port ' + upstreamPort)
  })
  req.pipe(upstream)
})
server.on('upgrade', (req, socket, head) => {
  const upstream = net.connect(upstreamPort, '127.0.0.1', () => {
    upstream.write(
      `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${Object.entries(req.headers)
        .map(([name, value]) => `${name}: ${value}`)
        .join('\r\n')}\r\n\r\n`
    )
    upstream.write(head)
    socket.pipe(upstream)
    upstream.pipe(socket)
  })
  upstream.on('error', () => socket.destroy())
  socket.on('error', () => upstream.destroy())
  socket.on('close', () => upstream.destroy())
})
server.listen(4173, '127.0.0.1', () => console.log('Landing preview: http://localhost:4173'))
