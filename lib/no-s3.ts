// Stands in for @aws-sdk/client-s3 (see next.config.ts). unzipper, which
// exceljs needs, can read zips from Amazon S3 and names that package, but it
// is optional and SpotCheck never uses it.
export {};
