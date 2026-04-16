'use strict';

const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');

module.exports = (env, argv) => {
  const isProd = argv.mode === 'production';

  return {
    entry: './src/index.js',
    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: 'index.js',
      clean: true,
    },
    target: 'web',
    mode: isProd ? 'production' : 'development',
    devtool: isProd ? false : 'inline-source-map',

    module: {
      rules: [
        {
          test: /\.js$/,
          exclude: /node_modules/,
          use: {
            loader: 'babel-loader',
            options: {
              presets: [
                ['@babel/preset-env', {
                  targets: { chrome: '88' }, // UXP engine is Chromium-based
                  modules: false,
                }],
              ],
            },
          },
        },
        {
          test: /\.css$/,
          use: [
            isProd ? MiniCssExtractPlugin.loader : 'style-loader',
            'css-loader',
          ],
        },
      ],
    },

    plugins: [
      new HtmlWebpackPlugin({
        template: './src/index.html',
        filename: 'index.html',
        inject: 'body',
        // Don't inject the script tag – index.html already has it
        scriptLoading: 'defer',
      }),

      ...(isProd ? [new MiniCssExtractPlugin({ filename: 'styles.css' })] : []),

      new CopyWebpackPlugin({
        patterns: [
          { from: 'manifest.json', to: 'manifest.json' },
        ],
      }),
    ],

    resolve: {
      extensions: ['.js'],
      // UXP provides these as globals – tell webpack not to bundle them
      alias: {
        uxp: false,
        ppro: false,
      },
    },

    externals: {
      // UXP runtime modules must not be bundled
      uxp: 'uxp',
      ppro: 'ppro',
    },

    performance: {
      hints: isProd ? 'warning' : false,
      maxAssetSize: 512 * 1024,
      maxEntrypointSize: 512 * 1024,
    },

    optimization: {
      minimize: isProd,
    },
  };
};
