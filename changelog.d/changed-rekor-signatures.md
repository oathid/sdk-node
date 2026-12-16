- Each release also writes its cosign signatures to Rekor, the public transparency log
  of Sigstore. The release has `checksums.txt.bundle` with the proof of the log entry of
  `checksums.txt`. The guide `docs/how-to/verify-signatures.md` tells how to examine a
  signature with the public key and with its log entry.
