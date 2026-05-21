const path = require('path');
const { WebpackManifestPlugin } = require('webpack-manifest-plugin');
const { CleanWebpackPlugin } = require('clean-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const Dotenv = require('dotenv-webpack');
const dotenv = require('dotenv');
const webpack = require('webpack');

dotenv.config({ path: path.resolve(__dirname, '.env') });

module.exports = (env, argv) => {
  const isProd = argv.mode === 'production';
  const s3Url = process.env.REACT_APP_S3_ENDPOINT_URL;
  const publicPath = isProd && s3Url ? `${s3Url}/static/ui/` : '/static/ui/';
  const jsFilename = isProd ? 'main.[contenthash].js' : '[name].js';
  const cssFilename = isProd ? 'main.[contenthash].css' : '[name].css';

  return {
    entry: './src/index.jsx',

    output: {
      path: path.resolve(__dirname, './static/ui'),
      filename: jsFilename,
      chunkFilename: jsFilename,
      publicPath,
    },

    resolve: {
      extensions: ['.js', '.jsx', '.json', '.ts', '.tsx'],
      alias: {
        '@': path.resolve(__dirname, 'src')
      }
    },

    module: {
      rules: [
        {
          test: /\.(js|jsx)$/,
          exclude: /node_modules/,
          use: 'babel-loader'
        },
        {
          test: /\.(ts|tsx)$/,
          exclude: /node_modules/,
          use: 'ts-loader'
        },
        {
          test: /\.css$/,
          use: [
            isProd ? MiniCssExtractPlugin.loader : 'style-loader',
            'css-loader',
            'postcss-loader'
          ]
        }
      ]
    },

    optimization: {
      minimize: isProd,
      splitChunks: false,
      runtimeChunk: false,
    },

    plugins: [
      new CleanWebpackPlugin(),
      new CopyWebpackPlugin({
        patterns: [
          { from: path.resolve(__dirname, 'public'), to: path.resolve(__dirname, 'static/ui') },
        ],
      }),
      new WebpackManifestPlugin({
        fileName: 'manifest.json',
        publicPath,
      }),
      new Dotenv(),
      ...(isProd
        ? [
            new MiniCssExtractPlugin({ filename: cssFilename }),
            new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }),
          ]
        : [])
    ],

    devtool: isProd ? false : 'source-map'
  };
};
