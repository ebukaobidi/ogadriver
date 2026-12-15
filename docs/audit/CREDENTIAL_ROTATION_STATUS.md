# Credential Rotation Status
- Hardcoded VPS, Stayport, LocationIQ, and test admin credentials have been removed from active backend/deploy source paths.
- **Outstanding Critical Risk:** Previously exposed credentials (VPS root password, Stayport secret, LocationIQ key, Google Maps key in mobile EAS/configs) remain **unrotated** externally and require immediate project owner rotation.
