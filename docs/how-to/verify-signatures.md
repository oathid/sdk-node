# Examine the signatures of a release

Each release of `oathid/sdk-node` has cosign signatures for these items:

- The images `ghcr.io/oathid/account-ui` and `ghcr.io/oathid/admin-ui`. Each image has
  a signature for its image index and for each manifest in the index. These manifests
  are the image of each platform and the provenance attestations of the build.
- The copies of the images on Docker Hub, `docker.io/oathid/account-ui` and
  `docker.io/oathid/admin-ui`. A copy has the same digest as the image on `ghcr.io`,
  and its own signatures in its Docker Hub repository. The first releases are only on
  `ghcr.io`.
- The file `checksums.txt`. This file has the SHA-256 checksum of each package file
  (`.tgz`) of the release.

The signatures use a key. Cosign also writes each signature to Rekor, the public
transparency log of Sigstore. A log entry is a public record of a signature: it has
the signature, the public key and the SHA-256 digest of the signed item. Thus a
signature from a stolen private key also shows in the log.

- With access to the internet, examine each signature with the public key and with
  its log entry.
- At a site without access to the internet, examine each signature with the public key
  only (`--insecure-ignore-tlog=true`).

The commands on this page are for cosign v2.6.6.

Release 0.5.0 and the releases before it have no signatures. A release with log
entries has the file `checksums.txt.bundle`. The earlier releases have no log entries:
examine them with `--insecure-ignore-tlog=true`.

## Release files

| File | Contents |
|---|---|
| `oathid-*.tgz` | The package files |
| `checksums.txt` | The SHA-256 checksum of each package file |
| `checksums.txt.sig` | The signature of `checksums.txt` |
| `checksums.txt.bundle` | The signature of `checksums.txt` and the proof of its log entry in Rekor |
| `cosign.pub` | The public key |

Cosign keeps the signature of an image in the repository of the image, with the tag
`sha256-<hex>.sig`. On this page, `<hex>` is the digest of the image index without the
prefix `sha256:`.

## Get the public key

Get `cosign.pub` one time from a source that you know is correct. Keep this copy. The
reference copy is the file `deploy/cosign.pub` in the repository `oathid/sdk-node`.

For each release, compare the `cosign.pub` of the release with your copy:

```bash
cmp cosign.pub /path/to/trusted/cosign.pub
```

If the two files are not the same, do not use the release. Tell the maintainers about
the problem. [SECURITY.md](../../SECURITY.md) gives the procedure.

With `--insecure-ignore-tlog=true`, cosign shows the warning below. Without access to
the internet, cosign also shows a warning about the TUF repository. These warnings are
normal at a site without access to the internet. Examine the log entries before, on a
computer with access to the internet.

```text
WARNING: Skipping tlog verification is an insecure practice that lacks transparency and auditability verification for the signature.
```

## Examine the package files

1. Download the files of the release into a new folder. Replace `0.6.0` with the
   version of the release:

   ```bash
   gh release download v0.6.0 --repo oathid/sdk-node --dir oathid-sdk-0.6.0
   cd oathid-sdk-0.6.0
   ```

2. Examine the signature of `checksums.txt` with its log entry:

   ```bash
   cosign verify-blob --key cosign.pub --bundle checksums.txt.bundle checksums.txt
   ```

   The command writes `Verified OK`. Cosign examines the signature with the public key
   of the project, and the log entry with the public key of Rekor. Cosign gets the
   public key of Rekor from the Sigstore TUF repository.

   Without access to the internet, or for a release without `checksums.txt.bundle`,
   examine the signature with the public key only:

   ```bash
   cosign verify-blob --key cosign.pub --insecure-ignore-tlog=true \
     --signature checksums.txt.sig checksums.txt
   ```

3. Examine the checksums of the package files:

   ```bash
   sha256sum -c checksums.txt
   ```

   Each line shows `OK`. On macOS, use `shasum -a 256 -c checksums.txt`.

If a command shows an error, do not use the package files.

## Examine an image with access to the registry

1. Get the digest of the image index:

   ```bash
   docker buildx imagetools inspect ghcr.io/oathid/account-ui:0.6.0 --format '{{.Manifest.Digest}}'
   ```

   The command writes `sha256:<hex>`.

2. Examine the signature of the image and its log entry:

   ```bash
   cosign verify --key cosign.pub ghcr.io/oathid/account-ui@sha256:<hex> > account-ui.json
   ```

   The command writes these lines:

   ```text
     - The cosign claims were validated
     - Existence of the claims in the transparency log was verified offline
     - The signatures were verified against the specified public key
   ```

   For a release without log entries, add `--insecure-ignore-tlog=true`.

3. Optional: read the log entry in Rekor. Get the log index:

   ```bash
   jq '.[0].optional.Bundle.Payload.logIndex' account-ui.json
   ```

   For `checksums.txt`, use `jq .rekorBundle.Payload.logIndex checksums.txt.bundle`.
   Open `https://search.sigstore.dev/?logIndex=<index>` in a browser. The entry has the
   public key of the project and the SHA-256 digest of the signed item.

4. Do steps 1 to 3 again for `ghcr.io/oathid/admin-ui`.

For an image on Docker Hub, use `docker.io/oathid/account-ui` and
`docker.io/oathid/admin-ui` in place of the `ghcr.io` names. The digest is the same.
The commands examine the signature in the Docker Hub repository.

Use the digest, not the tag, when you deploy the image. Thus you deploy the image that
you examined.

## Examine an image in an air gap

First, examine the image and its log entry on a computer with access to the internet
(see "Examine an image with access to the registry"). Then copy the image and its
signature to the site without access to the internet. At that site, examine the
signature with the public key only.

Use the digest of the image index. The two procedures below copy only the signature of
the image index, not the signatures of the platform images.

### Copy with cosign save and cosign load

On a computer with access to the internet, do these steps:

1. Get the digest of each image index (see "Examine an image with access to the
   registry").
2. Save each image and its signature into a folder:

   ```bash
   cosign save --dir account-ui ghcr.io/oathid/account-ui@sha256:<hex>
   cosign save --dir admin-ui ghcr.io/oathid/admin-ui@sha256:<hex>
   ```

3. Move the folders `account-ui` and `admin-ui`, and your copy of `cosign.pub`, to the
   site without access to the internet.

At the site without access to the internet, use one of these two procedures.

To examine a saved folder, do this step:

```bash
cosign verify --key cosign.pub --insecure-ignore-tlog=true --local-image account-ui
```

Make sure that the value `critical.image.docker-manifest-digest` in the output is the
digest that you saved.

To examine the image in your registry, do these steps:

1. Load the image and its signature into the registry:

   ```bash
   cosign load --dir account-ui registry.example.internal/oathid/account-ui:0.6.0
   ```

2. Examine the signature:

   ```bash
   cosign verify --key cosign.pub --insecure-ignore-tlog=true \
     registry.example.internal/oathid/account-ui@sha256:<hex>
   ```

Do the same steps for `admin-ui`. The digest does not change in your registry. Cosign
does not compare the registry name in the signature with the name of your registry.

### Copy with skopeo

skopeo does not copy the cosign signatures with the image. Thus copy the signature tag
as a second image.

On a computer with access to the internet, do these steps:

1. Get the signature tag of the image:

   ```bash
   cosign triangulate ghcr.io/oathid/account-ui@sha256:<hex>
   ```

   The command writes `ghcr.io/oathid/account-ui:sha256-<hex>.sig`.

2. Copy the image and its signature into the OCI layout folder `account-ui`:

   ```bash
   skopeo copy --all --preserve-digests \
     docker://ghcr.io/oathid/account-ui@sha256:<hex> oci:account-ui:0.6.0
   skopeo copy --preserve-digests \
     docker://ghcr.io/oathid/account-ui:sha256-<hex>.sig oci:account-ui:sha256-<hex>.sig
   ```

3. Move the folder `account-ui` and your copy of `cosign.pub` to the site without access
   to the internet.

At the site without access to the internet, do these steps:

1. Copy the image and its signature into your registry. Keep the signature tag:

   ```bash
   skopeo copy --all --preserve-digests \
     oci:account-ui:0.6.0 docker://registry.example.internal/oathid/account-ui:0.6.0
   skopeo copy --preserve-digests \
     oci:account-ui:sha256-<hex>.sig \
     docker://registry.example.internal/oathid/account-ui:sha256-<hex>.sig
   ```

2. Examine the signature:

   ```bash
   cosign verify --key cosign.pub --insecure-ignore-tlog=true \
     registry.example.internal/oathid/account-ui@sha256:<hex>
   ```

Do the same steps for `admin-ui`. Other tools, for example `oras copy`, can also copy
the image and the signature tag. The tool must keep the digests.

## Problems

| Message | Cause | Action |
|---|---|---|
| `no signatures found` | The registry does not have the signature tag of this digest. | Copy the signature tag. Use the digest of the image index. |
| `invalid signature when validating ASN.1 encoded signature` | The file or the image changed, or the public key is not correct. | Do not use the release. Compare `cosign.pub` with your copy. |
| The release has no file `checksums.txt.sig`. | The release has no signatures. | Do not use the release where signatures are necessary. |
| `signature not found in transparency log` | The signature has no entry in Rekor. The earlier releases have no log entries. | For an earlier release, add `--insecure-ignore-tlog=true`. For a release with log entries, do not use the release, and tell the maintainers. |
| `getting Rekor public keys` | Cosign cannot get the public key of Rekor from the Sigstore TUF repository. | Examine the log entries on a computer with access to the internet. |
