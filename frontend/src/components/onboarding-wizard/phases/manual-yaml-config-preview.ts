export const buildConfigPreview = (configPath: string) => `database:
  host: localhost
  port: 5432
  database: querylane
  username: querylane
  password: <your-password>
  ssl_mode: disable

# Querylane watches this file for changes:
# ${configPath}
`;
