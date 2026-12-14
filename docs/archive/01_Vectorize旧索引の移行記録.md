# Vectorize旧索引の移行記録

種類: 記録
実施日: 未確認
対象: World Foundation Siteの旧Vectorize索引

旧OpenAI索引の同期証跡と、旧BGE-M3索引への移行条件を記録します。

## 目的

該当なし

## 対象と方法

### 旧BGE-M3 / 1024次元移行 gate（履歴）

新しいBGE-M3 / 1024次元Production indexは、GitHub-connected Production deployment前に全件同期し、
ID集合、corpus version、日英namespace canaryを確認します。直前のOpenAI / 1536次元indexはrollback用に残します。PreviewはVectorize resource / bindingなし・
`SEARCH_ENABLED=false`を維持し、Productionだけを有効化します。canaryに失敗した場合は
`SEARCH_ENABLED=false`へ戻してPagefindを継続し、必要なら新しい互換indexを構築してbindingを切り替えます。

## 経過

該当なし

## 結果

Preview向けindexは置きません。PreviewはVectorize index、
binding、同期経路を持たず、Pagefindだけを検証します。Production indexはGitHub Actions run
[30602663665](https://github.com/acecore-systems/world-foundation-site/actions/runs/30602663665)
で公開buildと一致する135 vectorsへ同期した記録は旧OpenAI indexの証跡です。Voyage indexの完了判定には使いません。rootとPreviewは
`SEARCH_ENABLED="false"`、Productionだけを`"true"`にします。

## 判断

該当なし

## 残件

該当なし

## 参照

- [Vectorize検索運用](../04_運用設計/01_Vectorize検索運用.md)
