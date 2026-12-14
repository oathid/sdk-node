- The images `account-ui` and `admin-ui` have the new variable `OATHID_UI_TRUSTED_PROXIES`:
  the CIDR ranges of the load balancers in front of the image. Caddy keeps `X-Forwarded-For`
  from these peers and appends the address of the peer. Thus behind a load balancer, the
  server gets the address of each client, and one attacker cannot block the flow submits of
  all clients. Also set the load balancer in `OATHID_TRUSTED_PROXIES` of the server. The
  default value is empty, and Caddy then trusts no peer, as before.
