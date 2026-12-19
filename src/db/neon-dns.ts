import { lookup as systemLookup, type LookupAddress } from "node:dns";
import { Resolver } from "node:dns/promises";
import { Socket, type LookupFunction } from "node:net";

const FAILED_LOOKUP = new Set(["ENOTFOUND", "EAI_AGAIN", "EREFUSED", "ESERVFAIL"]);

/**
 * Some networks (mobile hotspots in particular) refuse to look up Neon hostnames.
 * When the system's DNS fails for one, ask public DNS servers instead. The server's
 * TLS certificate is still verified, so a wrong answer can't redirect the connection.
 */
const lookupWithFallback: LookupFunction = (hostname, options, callback) => {
  systemLookup(hostname, options, (err, address, family) => {
    if (!err || !FAILED_LOOKUP.has(err.code ?? "") || !hostname.endsWith(".neon.tech")) {
      return callback(err, address, family);
    }
    const resolver = new Resolver({ timeout: 5000, tries: 2 });
    resolver.setServers(["1.1.1.1", "8.8.8.8"]);
    resolver.resolve4(hostname).then(
      (ips) => {
        const addresses: LookupAddress[] = ips.map((ip) => ({ address: ip, family: 4 }));
        if (options.all) callback(null, addresses);
        else callback(null, addresses[0].address, 4);
      },
      () => callback(err, address, family),
    );
  });
};

/** Socket for node-postgres' `stream` option that resolves hosts with the fallback above. */
export function neonSocket(): Socket {
  const socket = new Socket();
  const connect = socket.connect.bind(socket) as (options: object) => Socket;
  // node-postgres calls connect(port, host), which leaves no room for a lookup function.
  socket.connect = ((port: number, host: string) =>
    connect({ port, host, lookup: lookupWithFallback })) as typeof socket.connect;
  return socket;
}
