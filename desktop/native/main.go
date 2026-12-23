// Build from a staging directory with receiver.zip beside this file.
package main

import (
	"archive/zip"
	"bytes"
	_ "embed"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

//go:embed receiver.zip
var payload []byte

func run() error {
	node, err := exec.LookPath("node")
	if err != nil {
		return fmt.Errorf("Install Node.js 24 from https://nodejs.org and reopen CastFlow")
	}
	folder, err := os.MkdirTemp("", "CastFlow-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(folder)
	z, err := zip.NewReader(bytes.NewReader(payload), int64(len(payload)))
	if err != nil {
		return err
	}
	for _, f := range z.File {
		if !filepath.IsLocal(f.Name) {
			return fmt.Errorf("Invalid resource")
		}
		if f.FileInfo().IsDir() {
			continue
		}
		target := filepath.Join(folder, f.Name)
		if err = os.MkdirAll(filepath.Dir(target), 0700); err != nil {
			return err
		}
		r, err := f.Open()
		if err != nil {
			return err
		}
		data, err := io.ReadAll(r)
		r.Close()
		if err != nil {
			return err
		}
		if err = os.WriteFile(target, data, 0600); err != nil {
			return err
		}
	}
	fmt.Print("CastFlow 0.3  |  Desktop receiver\n\n  1   Local receiver (default)\n  2   Phone pairing on a trusted private network (HTTPS)\n\nChoose 1 or 2 and press Enter: ")
	var choice string
	fmt.Scanln(&choice)
	args := []string{"desktop/launch.mjs"}
	if strings.TrimSpace(choice) == "2" {
		args = append(args, "--https", "--mdns")
	}
	fmt.Println("Keep this window open. Press Ctrl+C to stop.")
	cmd := exec.Command(node, args...)
	cmd.Dir = filepath.Join(folder, "CastFlow")
	cmd.Stdin = os.Stdin
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	return cmd.Run()
}
func main() {
	if err := run(); err != nil {
		fmt.Println(err)
		fmt.Println("Press Enter to close.")
		fmt.Scanln()
	}
}
