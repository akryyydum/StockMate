import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } = useServerDocumentContext();

  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content="#f86f0b" />
        <meta name="description" content="A secure home for your stock workflow." />
        <link rel="manifest" href="/manifest.json" />
        <title>StockMate</title>
        <ScrollViewStyleReset />
        <style>{`
          html,
          body,
          #root {
            width: 100%;
            min-width: 100%;
            min-height: 100%;
            margin: 0;
          }

          #root {
            min-height: 100vh;
            min-height: 100dvh;
          }

          body {
            overflow-x: hidden;
          }
        `}</style>
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
