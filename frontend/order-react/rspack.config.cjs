const path = require('node:path');
const rspack = require('@rspack/core');
const { ModuleFederationPlugin } = require('@module-federation/enhanced/rspack');

const PORT = Number(process.env.PORT ?? 4001);

/** @type {import('@rspack/core').Configuration} */
module.exports = {
  entry: './src/index.ts',
  mode: process.env.NODE_ENV === 'production' ? 'production' : 'development',
  devtool: 'source-map',
  output: {
    path: path.resolve(__dirname, 'dist'),
    publicPath: 'auto',
    clean: true,
  },
  // lazy compilation breaks the async bootstrap chunk used by Module Federation
  lazyCompilation: false,
  resolve: { extensions: ['.tsx', '.ts', '.js'] },
  module: {
    rules: [
      {
        test: /\.(ts|tsx)$/,
        exclude: /node_modules/,
        loader: 'builtin:swc-loader',
        options: {
          jsc: {
            parser: { syntax: 'typescript', tsx: true },
            transform: { react: { runtime: 'automatic' } },
          },
        },
      },
    ],
  },
  plugins: [
    new ModuleFederationPlugin({
      name: 'order',
      filename: 'remoteEntry.js',
      exposes: { './app': './src/mount.tsx' },
      dts: false,
    }),
    new rspack.HtmlRspackPlugin({ template: './public/index.html' }),
    // Ships public/_headers (CORS for the shell) with the build.
    new rspack.CopyRspackPlugin({
      patterns: [{ from: 'public', globOptions: { ignore: ['**/index.html'] } }],
    }),
  ],
  devServer: {
    port: PORT,
    hot: true,
    historyApiFallback: true,
    // the shell (another origin) downloads remoteEntry.js from here
    headers: { 'Access-Control-Allow-Origin': '*' },
  },
};
