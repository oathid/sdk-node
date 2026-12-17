- Each release pushes the image of the sample app, `ghcr.io/oathid/sample-web`, and copies
  it to Docker Hub as `docker.io/oathid/sample-web`, signed as the two UI images. The
  image is for development only. The quickstart of `oathid/oathid` starts it from the
  release asset `compose.yaml`, without a clone and without a build.
