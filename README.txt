きの伝質問箱 - セットアップ手順（修正版）

【ファイル】
index.html       画面
style.css        デザイン
app.js           動作プログラム
supabase.sql     データベース設定
README.txt       この説明

【今回の修正】
以前のSQLで発生した「asker_name does not exist」を避けるため、既存の questions テーブルを使わず、きの伝質問箱専用の kb_questions などのテーブルを使う構成に変更しました。既存テーブルは削除・変更しません。

【最初に一度だけ必要な設定】
1. Supabaseで使うプロジェクトを開く（以前のプロジェクトを使ってOK）。
2. 左側の SQL Editor → New query を開く。
3. このZIP内の supabase.sql を開き、'CHANGE-THIS-CODE' を自分だけが知る秘密コードに置き換える。
4. SQL全文を貼り付けて Run。
5. Project Settings → API から Project URL と anon / publishable key をコピー。
6. app.js の先頭にある SUPABASE_URL と SUPABASE_ANON_KEY に貼り付ける。
   ※ anon / publishable key は公開サイト用。Secret key は絶対に貼らないでください。
7. index.html / style.css / app.js の3ファイルを同じ場所に置いて GitHub Pages にアップロード。
   supabase.sql と README.txt はサイトにアップロードしなくてOK。

【機能】
・一般ユーザーは表示名だけで質問投稿（アカウント登録なし）
・カテゴリー自由入力
・タグ自由追加、人気タグ表示、タグで絞り込み
・質問に写真1枚添付（5MBまで）
・回答者は回答者名＋秘密コードでログイン
・回答者は未回答質問を一覧表示して回答
・回答にも写真1枚添付（5MBまで）
・回答者名と内部IDは公開画面に表示しない
・回答済みの質問と回答を公開
・回答者セッションは12時間で期限切れ

【回答者を追加する場合】
SQL Editorで次の形式を実行します（秘密コードは自分で設定）。
insert into public.kb_answerer_accounts(username, secret_hash)
values ('回答担当2', encode(extensions.digest('新しい秘密コード', 'sha256'), 'hex'));

【注意】
・SQLは同じプロジェクトで何度実行しても、専用テーブルを再作成しない構成です。
・既存の questions / answerer_accounts テーブルはそのまま残ります。
・秘密コードやSupabase Secret keyを app.js に書かないでください。
・公開投稿フォームは誰でも利用できます。公開前に運用ルールを決めてください。
