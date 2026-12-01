const express = require('express');
const router = express.Router();
const pool = require('../db');

router.get('/api/projects', async (req, res) => {
    try {
        const resultado = await pool.query(
            `SELECT
            projects.id,
            projects.name,
            projects.description,
            projects.created_at
        FROM projects
        INNER JOIN project_members
            ON projects.id = project_members.project_id
        WHERE project_members.user_id = $1
        ORDER BY projects.id`,
            [req.session.userId]
        );

        res.json(resultado.rows);

    } catch (erro) {
        console.error(erro);

        res.status(500).json({
            erro: 'Erro ao buscar projetos.'
        });
    }
});

router.post('/api/projects', async (req, res) => {
    try {
        const { name, description } = req.body;

        const nomeLimpo = typeof name === 'string' ? name.trim() : '';
        if (description !== undefined && typeof description !== 'string') {
            return res.status(400).json({
                erro: 'A descrição deve ser um texto válido.'
            });
        }
        if (!nomeLimpo) {
            return res.status(400).json({
                erro: 'O nome do projeto é obrigatório.'
            });
        }
        if (nomeLimpo.length > 150) {
            return res.status(400).json({
                erro: 'O nome do projeto deve ter no máximo 150 caracteres.'
            });
        }
        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            const resultado = await client.query(
                `INSERT INTO projects (name, description)
         VALUES ($1, $2)
         RETURNING *`,
                [nomeLimpo, description]
            );

            const projetoId = resultado.rows[0].id;

            await client.query(
                `INSERT INTO project_members (project_id, user_id, role)
         VALUES ($1, $2, 'leader')`,
                [projetoId, req.session.userId]
            );

            await client.query('COMMIT');

            res.status(201).json(resultado.rows[0]);

        } catch (erro) {
            await client.query('ROLLBACK');
            throw erro;

        } finally {
            client.release();
        }

    } catch (erro) {
        console.error(erro);

        res.status(500).json({
            erro: 'Erro ao cadastrar projeto.'
        });
    }
});

router.put('/api/projects/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { name, description } = req.body;
        const projetoId = Number(id);

        if (!Number.isInteger(projetoId) || projetoId <= 0) {
            return res.status(400).json({
                erro: 'ID do projeto inválido.'
            });
        }
        const permissao = await pool.query(
            `SELECT project_members.role
            FROM projects
            LEFT JOIN project_members
            ON projects.id = project_members.project_id
            AND project_members.user_id = $2
            WHERE projects.id = $1`,
            [projetoId, req.session.userId]
        );

        if (permissao.rows.length === 0) {
            return res.status(404).json({
                erro: 'Projeto não encontrado.'
            });
        }

        if (permissao.rows[0].role !== 'leader') {
            return res.status(403).json({
                erro: 'Somente o líder pode editar este projeto.'
            });
        }
        const nomeLimpo = typeof name === 'string' ? name.trim() : '';
        if (description !== undefined && typeof description !== 'string') {
            return res.status(400).json({
                erro: 'A descrição deve ser um texto válido.'
            });
        }
        if (!nomeLimpo) {
            return res.status(400).json({
                erro: 'O nome do projeto é obrigatório.'
            });
        }
        if (nomeLimpo.length > 150) {
            return res.status(400).json({
                erro: 'O nome do projeto deve ter no máximo 150 caracteres.'
            });
        }

        const resultado = await pool.query(
            `UPDATE projects
             SET name = $1, description = $2
             WHERE id = $3
             RETURNING *`,
            [nomeLimpo, description, projetoId]
        );

        if (resultado.rows.length === 0) {
            return res.status(404).json({
                erro: 'Projeto não encontrado.'
            });
        }

        res.json(resultado.rows[0]);

    } catch (erro) {
        console.error(erro);

        res.status(500).json({
            erro: 'Erro ao atualizar projeto.'
        });
    }
});

router.delete('/api/projects/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const projetoId = Number(id);

        if (!Number.isInteger(projetoId) || projetoId <= 0) {
            return res.status(400).json({
                erro: 'ID do projeto inválido.'
            });
        }
        const permissao = await pool.query(
            `SELECT project_members.role
            FROM projects
            LEFT JOIN project_members
            ON projects.id = project_members.project_id
            AND project_members.user_id = $2
            WHERE projects.id = $1`,
            [projetoId, req.session.userId]
        );

        if (permissao.rows.length === 0) {
            return res.status(404).json({
                erro: 'Projeto não encontrado.'
            });
        }

        if (permissao.rows[0].role !== 'leader') {
            return res.status(403).json({
                erro: 'Somente o líder pode excluir este projeto.'
            });
        }
        const resultado = await pool.query(
            'DELETE FROM projects WHERE id = $1 RETURNING *',
            [projetoId]
        );

        if (resultado.rows.length === 0) {
            return res.status(404).json({
                erro: 'Projeto não encontrado.'
            });
        }

        res.json({
            mensagem: 'Projeto excluído com sucesso.',
            projeto: resultado.rows[0]
        });

    } catch (erro) {
        console.error(erro);

        if (erro.code === '23503') {
            return res.status(409).json({
                erro: 'Não é possível excluir este projeto porque ele possui tarefas ou membros vinculados.'
            });
        }

        res.status(500).json({
            erro: 'Erro ao excluir projeto.'
        });
    }
});


module.exports = router;