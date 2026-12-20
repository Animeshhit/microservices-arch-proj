const path = require('node:path');
const rspack = require('@rspack/core');

const PORT = Number(process.env.PORT ?? 4000);
const target = (envName, fallback) => process.env[envName] ?? fallback;

/** @type {import('@rspack/core').Configuration} */
module.exports = {
  entry: './src/index.tsx',
  mode: process.env.NODE_ENV === 'production' ? 'production' : 'development',
  devtool: 'source-map',
  output: {
    path: path.resolve(__dirname, 'dist'),
    publicPath: '/',
    clean: true,
  },
  lazyCompilation: false,
  resolve: {
    extensions: ['.tsx', '.ts', '.js'],
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  module: {
    rules: [
      { test: /\.css$/, use: ['postcss-loader'], type: 'css/auto' },
      { test: /\.(woff2?|ttf)$/, type: 'asset/resource' },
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
    new rspack.HtmlRspackPlugin({ template: './public/index.html' }),
    new rspack.CopyRspackPlugin({
      patterns: [{ from: 'public', globOptions: { ignore: ['**/index.html'] } }],
    }),
  ],
  devServer: {
    port: PORT,
    hot: true,
    historyApiFallback: true,
    // Same-origin API access: the browser only talks to the shell, no CORS needed.
    proxy: [
      {
        context: ['/api/auth'],
        target: target('AUTH_SERVICE_URL', 'http://127.0.0.1:3003'),
        pathRewrite: { '^/api/auth': '' },
      },
      {
        context: ['/api/admin'],
        target: target('ADMIN_SERVICE_URL', 'http://127.0.0.1:3002'),
        pathRewrite: { '^/api/admin': '' },
      },
      {
        context: ['/api/order'],
        target: target('ORDER_SERVICE_URL', 'http://127.0.0.1:3001'),
        pathRewrite: { '^/api/order': '' },
      },
    ],
  },
};
